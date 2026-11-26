import { ENV } from '../config/env.js';
import { computeCombinedBoundingBox } from '../utils/geoUtils.js';

const OVERPASS_CACHE_TTL_MS = 5 * 60 * 1000;
const OVERPASS_TIMEOUT_MS = 16000;
const TRANSIENT_HTTP_STATUSES = new Set([429, 502, 503, 504]);
const SEARCH_CATEGORIES = [
  'hospital',
  'clinic',
  'doctors',
  'police',
  'street_lamp',
  'bus_stop',
  'shelter',
];

const overpassCache = new Map();

export function clearOverpassCache() {
  overpassCache.clear();
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true }
    );
  });
}

/**
 * Sample unique, deduplicated coordinates along all returned route polylines
 * so Overpass searches the complete route corridors without scanning the entire city
 * or sending one request per route point.
 */
function sampleUniqueCorridorPoints(
  routes,
  minDegSpacing = 0.011,
  maxPoints = 20
) {
  const pts = [];
  for (const route of routes) {
    for (const [lat, lng] of route.coordinates || []) {
      const tooClose = pts.some(
        ([plat, plng]) => Math.hypot(lat - plat, lng - plng) < minDegSpacing
      );
      if (!tooClose) {
        pts.push([lat, lng]);
      }
    }
  }

  if (pts.length <= maxPoints) return pts;

  const thinned = [pts[0]];
  const step = (pts.length - 1) / (maxPoints - 1);
  for (let i = 1; i < maxPoints - 1; i++) {
    thinned.push(pts[Math.round(i * step)]);
  }
  thinned.push(pts[pts.length - 1]);
  return thinned;
}

/**
 * Build an Overpass QL query covering all route corridors.
 * Compact routes use an expanded bbox (~800m buffer);
 * larger corridors use deduplicated corridor-sampled `around` searches.
 */
function buildOverpassQuery(routes, bbox, { omitStreetlights = false } = {}) {
  const isCompactBbox = bbox.latSpan <= 0.065 && bbox.lonSpan <= 0.065;

  if (isCompactBbox) {
    const bboxStr = `${bbox.south.toFixed(5)},${bbox.west.toFixed(
      5
    )},${bbox.north.toFixed(5)},${bbox.east.toFixed(5)}`;

    const streetLampClause = omitStreetlights
      ? ''
      : `node["highway"="street_lamp"](${bboxStr});`;

    return {
      query: `
[out:json][timeout:18];
(
  nwr["amenity"="police"](${bboxStr});
  nwr["amenity"="hospital"](${bboxStr});
  nwr["amenity"="clinic"](${bboxStr});
  nwr["amenity"="doctors"](${bboxStr});
  nwr["amenity"="shelter"](${bboxStr});
  node["highway"="bus_stop"](${bboxStr});
  ${streetLampClause}
);
out center;
      `.trim(),
      streetlightsQueried: !omitStreetlights,
      streetlightsOmittedReason: omitStreetlights
        ? 'Dense streetlight query omitted after Overpass timeout; facilities retrieved without streetlight nodes.'
        : null,
      searchStrategy: 'expanded-route-bbox',
    };
  }

  const corridorPoints = sampleUniqueCorridorPoints(routes, 0.011, 20);
  const aroundList = corridorPoints
    .map(([lat, lng]) => `${lat.toFixed(5)},${lng.toFixed(5)}`)
    .join(',');

  const streetLampClause = omitStreetlights
    ? ''
    : `node(around:450,${aroundList})["highway"="street_lamp"];`;

  return {
    query: `
[out:json][timeout:18];
(
  nwr(around:900,${aroundList})["amenity"="police"];
  nwr(around:900,${aroundList})["amenity"="hospital"];
  nwr(around:900,${aroundList})["amenity"="clinic"];
  nwr(around:900,${aroundList})["amenity"="doctors"];
  nwr(around:900,${aroundList})["amenity"="shelter"];
  node(around:600,${aroundList})["highway"="bus_stop"];
  ${streetLampClause}
);
out center;
    `.trim(),
    streetlightsQueried: !omitStreetlights,
    streetlightsOmittedReason: omitStreetlights
      ? 'Dense streetlight query omitted after Overpass timeout; facilities retrieved without streetlight nodes.'
      : null,
    searchStrategy: 'corridor-sampled-around',
  };
}

/**
 * Extract coordinates from node, way, or relation elements.
 */
function extractElementCoordinates(el) {
  if (typeof el.lat === 'number' && typeof el.lon === 'number') {
    return { lat: el.lat, lng: el.lon };
  }
  if (
    el.center &&
    typeof el.center.lat === 'number' &&
    typeof el.center.lon === 'number'
  ) {
    return { lat: el.center.lat, lng: el.center.lon };
  }
  if (el.bounds) {
    const { minlat, maxlat, minlon, maxlon } = el.bounds;
    if (
      typeof minlat === 'number' &&
      typeof maxlat === 'number' &&
      typeof minlon === 'number' &&
      typeof maxlon === 'number'
    ) {
      return {
        lat: (minlat + maxlat) / 2,
        lng: (minlon + maxlon) / 2,
      };
    }
  }
  if (Array.isArray(el.geometry) && el.geometry.length > 0) {
    const pt = el.geometry[Math.floor(el.geometry.length / 2)];
    if (typeof pt?.lat === 'number' && typeof pt?.lon === 'number') {
      return { lat: pt.lat, lng: pt.lon };
    }
  }
  return null;
}

/**
 * Parse OSM node/way/relation into one of the 6 SafeRoute facility categories.
 */
function classifyElement(el) {
  const coords = extractElementCoordinates(el);
  if (!coords) return null;

  const tags = el.tags || {};
  let category = null;
  let subType = '';

  if (tags.amenity === 'police') {
    category = 'police';
    subType = 'Police Station';
  } else if (tags.amenity === 'hospital') {
    category = 'hospital';
    subType = 'Hospital';
  } else if (tags.amenity === 'clinic' || tags.amenity === 'doctors') {
    category = 'clinic';
    subType = tags.amenity === 'doctors' ? 'Doctors / Clinic' : 'Clinic';
  } else if (tags.highway === 'street_lamp') {
    category = 'streetlight';
    subType = 'Streetlight';
  } else if (tags.highway === 'bus_stop') {
    category = 'bus_stop';
    subType = 'Bus Stop';
  } else if (tags.amenity === 'shelter') {
    category = 'shelter';
    subType = 'Public Shelter';
  }

  if (!category) return null;

  const osmName = tags.name || tags['name:en'] || null;
  const osmRef = `${el.type}/${el.id}`;
  const osmUrl = `https://www.openstreetmap.org/${el.type}/${el.id}`;

  const extraTags = [];
  if (tags.operator) extraTags.push(`Operator: ${tags.operator}`);
  if (tags['addr:street']) extraTags.push(`Street: ${tags['addr:street']}`);
  if (tags.phone || tags['contact:phone']) {
    extraTags.push(`Phone: ${tags.phone || tags['contact:phone']}`);
  }
  if (tags.shelter_type) extraTags.push(`Type: ${tags.shelter_type}`);
  if (tags.lamp_type) extraTags.push(`Lamp: ${tags.lamp_type}`);
  if (tags.lit) extraTags.push(`Lit tag: ${tags.lit}`);

  return {
    id: `${el.type}-${el.id}`,
    osmType: el.type,
    osmId: el.id,
    osmRef,
    osmUrl,
    category,
    subType,
    name: osmName || `Unnamed ${subType}`,
    hasExplicitName: Boolean(osmName),
    lat: coords.lat,
    lng: coords.lng,
    openingHours: tags.opening_hours || null,
    extraInfo: extraTags,
  };
}

/**
 * Single sequential Overpass HTTP POST with timeout & JSON validation.
 */
async function postOverpass(endpoint, query, signal, timeoutMs) {
  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), timeoutMs);
  const combinedSignal = signal
    ? AbortSignal.any([signal, timeoutController.signal])
    : timeoutController.signal;

  try {
    const body = new URLSearchParams({ data: query });
    const response = await fetch(endpoint, {
      method: 'POST',
      signal: combinedSignal,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: body.toString(),
    });

    if (!response.ok) {
      const err = new Error(`Overpass HTTP ${response.status}`);
      err.status = response.status;
      err.isTimeout = response.status === 504;
      throw err;
    }

    const json = await response.json();
    if (!json || !Array.isArray(json.elements)) {
      const err = new Error('Overpass returned invalid JSON payload.');
      err.status = 502;
      throw err;
    }
    return json;
  } catch (err) {
    if (err?.name === 'AbortError' && !signal?.aborted) {
      const timeoutErr = new Error('Overpass request timed out');
      timeoutErr.isTimeout = true;
      timeoutErr.status = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Execute an Overpass query sequentially across configured endpoints
 * with controlled exponential backoff on transient 429/502/503/504 errors.
 * Never sends simultaneous duplicate queries to multiple endpoints.
 */
async function executeWithBackoff({
  endpoints,
  query,
  signal,
  timeoutMs,
  maxRetriesPerEndpoint = 1,
}) {
  let lastError = null;

  for (let eIdx = 0; eIdx < endpoints.length; eIdx++) {
    const endpoint = endpoints[eIdx];

    if (eIdx > 0) {
      // Brief pause before falling back to another endpoint
      await sleep(700, signal);
    }

    for (let attempt = 0; attempt <= maxRetriesPerEndpoint; attempt++) {
      if (attempt > 0) {
        const backoffMs = 800 * Math.pow(2, attempt - 1);
        await sleep(backoffMs, signal);
      }

      try {
        const data = await postOverpass(endpoint, query, signal, timeoutMs);
        return { data, endpointUsed: endpoint };
      } catch (err) {
        if (err?.name === 'AbortError' && signal?.aborted) {
          throw err;
        }

        lastError = err;
        console.warn(
          `[SafeRoute Overpass] Attempt ${attempt + 1} failed (${endpoint}):`,
          err?.message || err
        );

        const shouldRetrySameEndpoint =
          attempt < maxRetriesPerEndpoint &&
          (TRANSIENT_HTTP_STATUSES.has(err?.status) || err?.isTimeout);

        if (!shouldRetrySameEndpoint) {
          break;
        }
      }
    }
  }

  return { data: null, endpointUsed: null, lastError };
}

/**
 * Cache key incorporates geographic query area (rounded bbox) + search categories.
 */
function buildCacheKey(bbox, categories = SEARCH_CATEGORIES) {
  const areaKey = [
    bbox.south.toFixed(3),
    bbox.west.toFixed(3),
    bbox.north.toFixed(3),
    bbox.east.toFixed(3),
  ].join(',');
  return `${areaKey}|${categories.join(',')}`;
}

/**
 * Query OpenStreetMap Overpass API for safety-relevant geographic facilities
 * along all candidate OSRM route corridors.
 *
 * Distinct return statuses:
 * - 'success': Overpass succeeded and returned >= 1 mapped facilities
 * - 'no_mapped_results': Overpass succeeded cleanly with 0 mapped facilities
 * - 'timeout': Request(s) timed out
 * - 'api_unavailable': Public Overpass servers returned 429/5xx or network error
 *
 * Never caches failed responses.
 */
export async function fetchGeographicSafetyData(
  routes,
  {
    signal,
    bypassCache = false,
    timeoutMs = OVERPASS_TIMEOUT_MS,
    endpointsOverride = null,
  } = {}
) {
  const bbox = computeCombinedBoundingBox(routes, 0.0075);
  if (!bbox) {
    return {
      status: 'api_unavailable',
      facilities: [],
      streetlightsQueried: false,
      streetlightsOmittedReason: 'Route bounding box unavailable.',
      errorMessage: 'Unable to determine geographic bounds for route.',
      endpointUsed: null,
      fromCache: false,
      cachedAt: null,
    };
  }

  const cacheKey = buildCacheKey(bbox);
  if (!bypassCache && overpassCache.has(cacheKey)) {
    const cached = overpassCache.get(cacheKey);
    if (Date.now() - cached.timestamp < OVERPASS_CACHE_TTL_MS) {
      return {
        ...cached.result,
        fromCache: true,
        cachedAt: cached.timestamp,
      };
    }
    overpassCache.delete(cacheKey);
  }

  const plan = buildOverpassQuery(routes, bbox, { omitStreetlights: false });

  const endpoints = (
    endpointsOverride || [
      ENV.OVERPASS_BASE_URL,
      ENV.OVERPASS_FALLBACK_URL,
      ENV.OVERPASS_TERTIARY_URL,
    ]
  ).filter(Boolean);

  let finalPlan = plan;
  let attemptResult = await executeWithBackoff({
    endpoints,
    query: plan.query,
    signal,
    timeoutMs,
    maxRetriesPerEndpoint: 1,
  });

  // Controlled lean retry (omitting dense street_lamp nodes) if full query failed
  if (!attemptResult.data) {
    const leanPlan = buildOverpassQuery(routes, bbox, {
      omitStreetlights: true,
    });
    const leanResult = await executeWithBackoff({
      endpoints: endpoints.slice(0, 2),
      query: leanPlan.query,
      signal,
      timeoutMs,
      maxRetriesPerEndpoint: 0,
    });
    if (leanResult.data) {
      attemptResult = leanResult;
      finalPlan = leanPlan;
    } else if (leanResult.lastError) {
      attemptResult.lastError = leanResult.lastError;
    }
  }

  if (!attemptResult.data) {
    const lastError = attemptResult.lastError;
    const isTimeout = Boolean(lastError?.isTimeout || lastError?.status === 504);
    const status = isTimeout ? 'timeout' : 'api_unavailable';

    const errorMessage = isTimeout
      ? 'Overpass API request timed out while querying corridor facilities. Routes remain visible; retry to fetch OpenStreetMap data.'
      : lastError?.status === 429
        ? 'Public Overpass servers are temporarily rate-limiting requests (HTTP 429). Please retry shortly.'
        : 'Public Overpass servers are temporarily unavailable. OSRM routes remain displayed.';

    console.error('[SafeRoute Overpass] Retrieval failed:', {
      status,
      error: lastError?.message || lastError,
    });

    // Do NOT cache failed responses
    return {
      status,
      facilities: [],
      streetlightsQueried: finalPlan.streetlightsQueried,
      streetlightsOmittedReason: finalPlan.streetlightsOmittedReason,
      errorMessage,
      endpointUsed: null,
      fromCache: false,
      cachedAt: null,
    };
  }

  const seen = new Set();
  const facilities = [];

  for (const el of attemptResult.data.elements) {
    const parsed = classifyElement(el);
    if (!parsed) continue;
    if (seen.has(parsed.id)) continue;
    seen.add(parsed.id);
    facilities.push(parsed);
  }

  const finalStatus =
    facilities.length > 0 ? 'success' : 'no_mapped_results';

  const result = {
    status: finalStatus,
    facilities,
    streetlightsQueried: finalPlan.streetlightsQueried,
    streetlightsOmittedReason: finalPlan.streetlightsOmittedReason,
    searchStrategy: finalPlan.searchStrategy,
    errorMessage: null,
    endpointUsed: attemptResult.endpointUsed,
    fromCache: false,
    cachedAt: Date.now(),
  };

  // Cache only successful Overpass responses (including valid 0-result responses)
  overpassCache.set(cacheKey, { timestamp: Date.now(), result });
  return result;
}
