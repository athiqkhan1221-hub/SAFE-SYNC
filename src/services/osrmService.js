import { ENV } from '../config/env.js';

const OSRM_TIMEOUT_MS = 15000;
const OSRM_RETRY_STATUSES = new Set([429, 502, 503, 504]);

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

function isValidCoordinatePair(point) {
  return (
    point &&
    typeof point.lat === 'number' &&
    typeof point.lng === 'number' &&
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    point.lat >= -90 &&
    point.lat <= 90 &&
    point.lng >= -180 &&
    point.lng <= 180
  );
}

/**
 * Create a typed Error so the UI can distinguish NoRoute, Timeout, Network,
 * Invalid Coordinates, and Server errors cleanly.
 */
function createOsrmError(message, errorType, status = null) {
  const err = new Error(message);
  err.errorType = errorType;
  err.status = status;
  return err;
}

function formatStepInstruction(step) {
  const maneuver = step.maneuver || {};
  const mType = (maneuver.type || '').trim().toLowerCase();
  const modifier = (maneuver.modifier || '').trim().toLowerCase();
  const exitNum = maneuver.exit;
  const road = (step.name || '').trim() || (step.ref || '').trim();
  const onRoad = road ? ` onto ${road}` : '';

  if (mType === 'depart') {
    const dir = modifier ? ` ${modifier}` : '';
    return road
      ? `Head${dir} on ${road}`
      : `Head${dir} to begin route`.trim();
  }
  if (mType === 'arrive') {
    return modifier === 'left' || modifier === 'right'
      ? `Arrive at your destination on the ${modifier}`
      : 'You have arrived at your destination';
  }
  if (mType === 'roundabout' || mType === 'rotary') {
    const exitPart = exitNum ? `take exit ${exitNum}` : 'enter the roundabout';
    return `At the roundabout, ${exitPart}${onRoad}`;
  }
  if (mType === 'exit roundabout') {
    return `Exit the roundabout${onRoad}`;
  }
  if (mType === 'merge') {
    return `Merge ${modifier || 'ahead'}${onRoad}`.trim();
  }
  if (mType === 'fork') {
    return `Keep ${modifier || 'straight'} at the fork${onRoad}`.trim();
  }
  if (mType === 'end of road') {
    return `At the end of the road, turn ${modifier || 'ahead'}${onRoad}`.trim();
  }
  if (mType === 'continue') {
    if (modifier && modifier !== 'straight') {
      return `Continue ${modifier}${onRoad}`.trim();
    }
    return road ? `Continue straight on ${road}` : 'Continue straight';
  }
  if (mType === 'new name') {
    return road ? `Continue onto ${road}` : 'Continue straight';
  }
  if (modifier === 'straight' || !modifier) {
    return `Continue straight${onRoad}`.trim();
  }
  return `Turn ${modifier}${onRoad}`.trim();
}

/**
 * Extract readable road names and turn-by-turn steps from OSRM route legs.
 */
function extractRoadDetails(route, index) {
  const legs = Array.isArray(route.legs) ? route.legs : [];
  const stepNames = [];
  const steps = [];
  let totalSteps = 0;
  let namedSteps = 0;

  for (const leg of legs) {
    for (const step of leg.steps || []) {
      totalSteps += 1;
      const name = (step.name || '').trim();
      const ref = (step.ref || '').trim();
      const label = name || ref;
      if (label) {
        namedSteps += 1;
        if (!stepNames.includes(label)) {
          stepNames.push(label);
        }
      }
      const maneuver = step.maneuver || {};
      const loc = maneuver.location;
      steps.push({
        index: steps.length,
        instruction: formatStepInstruction(step),
        maneuverType: (maneuver.type || 'turn').trim().toLowerCase(),
        modifier: (maneuver.modifier || 'straight').trim().toLowerCase(),
        roadName: label || 'Unnamed road',
        distanceMeters: Number(step.distance || 0),
        durationSeconds: Number(step.duration || 0),
        location:
          Array.isArray(loc) && loc.length >= 2
            ? [Number(loc[1]), Number(loc[0])]
            : null,
      });
    }
  }

  const legSummary = legs
    .map((l) => (l.summary || '').trim())
    .filter(Boolean)
    .join(' / ');

  const primaryCorridor =
    legSummary ||
    stepNames.slice(0, 2).join(' & ') ||
    `Alternative Corridor ${index + 1}`;

  const routeLetter =
    index < 26 ? String.fromCharCode(65 + index) : String(index + 1);

  return {
    name: `Route ${routeLetter} — via ${primaryCorridor}`,
    shortName: `Route ${routeLetter}`,
    corridorSummary: primaryCorridor,
    roadNames: stepNames.slice(0, 8),
    steps,
    totalSteps,
    namedRoadRatio: totalSteps > 0 ? namedSteps / totalSteps : 0,
  };
}

/**
 * Validate OSRM route geometry, distance, and duration before rendering.
 */
function normalizeAndValidateRoute(route, index) {
  if (!route || typeof route !== 'object') return null;
  if (
    typeof route.distance !== 'number' ||
    !Number.isFinite(route.distance) ||
    route.distance <= 0
  ) {
    return null;
  }
  if (
    typeof route.duration !== 'number' ||
    !Number.isFinite(route.duration) ||
    route.duration <= 0
  ) {
    return null;
  }

  const geom = route.geometry;
  if (
    !geom ||
    geom.type !== 'LineString' ||
    !Array.isArray(geom.coordinates) ||
    geom.coordinates.length < 2
  ) {
    return null;
  }

  const coordinates = [];
  for (const pair of geom.coordinates) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const [lng, lat] = pair;
    if (
      typeof lat === 'number' &&
      typeof lng === 'number' &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      coordinates.push([lat, lng]);
    }
  }

  if (coordinates.length < 2) return null;

  const roadDetails = extractRoadDetails(route, index);
  return {
    id: `osrm-route-${index}`,
    index,
    distanceMeters: route.distance,
    durationSeconds: route.duration,
    coordinates,
    ...roadDetails,
  };
}

/**
 * Fetch driving routes from the public OSRM Routing API.
 * Uses alternatives=2&steps=true&geometries=geojson&overview=full.
 * Validates coordinates, HTTP status, JSON payload, OSRM code, and geometry.
 * Implements controlled exponential backoff for transient 429/5xx errors.
 */
export async function fetchOSRMRoutes(
  start,
  end,
  { signal, timeoutMs = OSRM_TIMEOUT_MS, maxRetries = 2 } = {}
) {
  if (!isValidCoordinatePair(start) || !isValidCoordinatePair(end)) {
    throw createOsrmError(
      'Invalid starting location or destination coordinates. Please select valid locations.',
      'invalid_coords'
    );
  }

  if (
    Math.abs(start.lat - end.lat) < 0.0001 &&
    Math.abs(start.lng - end.lng) < 0.0001
  ) {
    throw createOsrmError(
      'Starting location and destination are nearly identical. Please select distinct locations.',
      'invalid_coords'
    );
  }

  const coords = `${start.lng},${start.lat};${end.lng},${end.lat}`;
  const url = `${ENV.OSRM_BASE_URL}/route/v1/driving/${coords}?alternatives=2&steps=true&geometries=geojson&overview=full`;

  let lastErr = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    if (attempt > 0) {
      const backoffMs = 600 * Math.pow(2, attempt - 1);
      await sleep(backoffMs, signal);
    }

    const timeoutController = new AbortController();
    const timeoutId = setTimeout(() => timeoutController.abort(), timeoutMs);
    const combinedSignal = signal
      ? AbortSignal.any([signal, timeoutController.signal])
      : timeoutController.signal;

    try {
      const response = await fetch(url, {
        signal: combinedSignal,
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        console.error('[SafeRoute OSRM] HTTP error:', response.status, url);
        if (OSRM_RETRY_STATUSES.has(response.status) && attempt < maxRetries) {
          lastErr = createOsrmError(
            `OSRM routing service returned HTTP ${response.status}.`,
            'server',
            response.status
          );
          continue;
        }
        throw createOsrmError(
          response.status === 429
            ? 'OSRM routing server is temporarily rate-limiting requests. Please try again in a moment.'
            : `OSRM routing service returned HTTP ${response.status}. Please try again shortly.`,
          'server',
          response.status
        );
      }

      let data;
      try {
        data = await response.json();
      } catch (parseErr) {
        console.error('[SafeRoute OSRM] Invalid JSON response:', parseErr);
        throw createOsrmError(
          'OSRM returned an invalid response format. Please retry.',
          'server'
        );
      }

      if (!data || typeof data !== 'object') {
        throw createOsrmError('OSRM returned an empty response.', 'server');
      }

      if (data.code === 'NoRoute' || data.code === 'NoSegment') {
        console.warn('[SafeRoute OSRM] NoRoute/NoSegment:', data);
        throw createOsrmError(
          'No drivable road route was found between these two locations (NoRoute).',
          'no_route'
        );
      }

      if (data.code === 'InvalidQuery' || data.code === 'InvalidValue') {
        console.error('[SafeRoute OSRM] Invalid query:', data);
        throw createOsrmError(
          data.message || 'Invalid coordinates were sent to OSRM.',
          'invalid_coords'
        );
      }

      if (data.code !== 'Ok' || !Array.isArray(data.routes)) {
        console.error('[SafeRoute OSRM] Unexpected OSRM code:', data);
        throw createOsrmError(
          data.message || 'Routing engine could not compute a route.',
          'server'
        );
      }

      const validRoutes = data.routes
        .map((route, idx) => normalizeAndValidateRoute(route, idx))
        .filter(Boolean);

      if (validRoutes.length === 0) {
        throw createOsrmError(
          'OSRM did not return a valid route geometry for these coordinates.',
          'no_route'
        );
      }

      return validRoutes;
    } catch (err) {
      if (err?.name === 'AbortError') {
        if (signal?.aborted) throw err;
        lastErr = createOsrmError(
          'Route calculation timed out waiting for the OSRM server. Please retry.',
          'timeout'
        );
        console.error('[SafeRoute OSRM] Request timeout:', url);
        if (attempt < maxRetries) continue;
        throw lastErr;
      }

      if (err?.errorType) {
        throw err;
      }

      if (err instanceof TypeError) {
        console.error('[SafeRoute OSRM] Network failure:', err);
        lastErr = createOsrmError(
          'Network error reaching the OSRM routing server. Check your connection and retry.',
          'network'
        );
        if (attempt < maxRetries) continue;
        throw lastErr;
      }

      console.error('[SafeRoute OSRM] Unexpected error:', err);
      throw err;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw (
    lastErr ||
    createOsrmError('Unable to retrieve routes from OSRM.', 'server')
  );
}
