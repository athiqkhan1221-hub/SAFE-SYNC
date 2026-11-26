import { ENV } from '../config/env.js';
import { formatDistance, formatDuration } from '../utils/geoUtils.js';

/**
 * Future-ready AI Explanation Interface.
 *
 * MVP Mode: Generates a dynamic, evidence-based brief directly from retrieved
 * OSRM route metrics and OpenStreetMap Overpass facility observations.
 *
 * Future Phase: Connects to FastAPI + Google Gemini + LangGraph via VITE_API_BASE_URL.
 */
export function buildRouteExplanation({
  comparison,
  selectedRouteId,
  travelMode,
  overpassResult,
}) {
  const {
    routes = [],
    recommendedRouteId,
    shortestRouteId,
    hasSufficientData,
    overpassStatus,
    overpassFailed,
    corridorRadiusMeters = 300,
    insufficiencyReason,
  } = comparison || {};

  const engineMeta = {
    mode: ENV.FUTURE_API_BASE_URL
      ? 'backend-ready'
      : 'local-structured-analysis',
    label: 'Deterministic Geographic Brief (FastAPI + Gemini Ready)',
  };

  if (!routes || routes.length === 0) {
    return null;
  }

  const recommended = routes.find((r) => r.id === recommendedRouteId) || null;
  const shortest = routes.find((r) => r.id === shortestRouteId) || routes[0];
  const activeRoute =
    routes.find((r) => r.id === selectedRouteId) || recommended || routes[0];

  const modeLabel = travelMode === 'night' ? 'Night Mode' : 'Day Mode';

  if (!hasSufficientData || !recommended) {
    const statusHeadline =
      overpassStatus === 'timeout'
        ? 'Overpass Timeout — Facility Evidence Unknown'
        : overpassFailed
          ? 'Overpass API Unavailable — Facility Evidence Unknown'
          : 'No Mapped OpenStreetMap Facilities Found';

    const detailLine = overpassFailed
      ? `${
          overpassResult?.errorMessage ||
          'OpenStreetMap Overpass servers did not respond.'
        } OSRM returned ${routes.length} valid ${
          routes.length === 1 ? 'route' : 'routes'
        }; ${activeRoute.name} measures ${activeRoute.distanceLabel} (est. ${
          activeRoute.durationLabel
        }).`
      : `OpenStreetMap Overpass responded cleanly with 0 mapped facilities within ${corridorRadiusMeters} m of the ${
          routes.length === 1 ? 'route' : 'routes'
        }. Absence of mapped OpenStreetMap features indicates Unknown coverage, not Unsafe conditions.`;

    return {
      headline: statusHeadline,
      recommendedLabel: null,
      paragraphs: [
        insufficiencyReason ||
          'Insufficient geographic information to make a reliable safety comparison.',
        detailLine,
        ...(routes.length === 1
          ? [
              'Note: OSRM returned 1 valid route and no alternative corridors were available. No synthetic route was fabricated.',
            ]
          : []),
      ],
      highlights: [
        `Mode: ${modeLabel}`,
        `OSRM Routes: ${routes.length}`,
        `Selected: ${activeRoute.distanceLabel} / ${activeRoute.durationLabel}`,
        overpassResult?.fromCache
          ? 'Source: Cached Data'
          : overpassStatus === 'timeout'
            ? 'Status: Timeout'
            : overpassFailed
              ? 'Status: API Unavailable'
              : 'Status: No Mapped Results (Unknown)',
      ],
      disclaimer:
        'OpenStreetMap mapped evidence only. Missing map data is Unknown (not Unsafe) and no recommendation is forced without facility evidence.',
      engineMeta,
    };
  }

  const m = recommended.metrics;
  const isAlsoShortest = recommended.id === shortest.id;
  const extraMeters = Math.max(
    0,
    recommended.distanceMeters - shortest.distanceMeters
  );
  const extraSeconds = Math.max(
    0,
    recommended.durationSeconds - shortest.durationSeconds
  );

  const facilityDetails = `${m.policeCount} mapped police ${
    m.policeCount === 1 ? 'station' : 'stations'
  }, ${m.medicalCount} mapped hospitals & clinics (${m.hospitalCount} ${
    m.hospitalCount === 1 ? 'hospital' : 'hospitals'
  }, ${m.clinicCount} ${
    m.clinicCount === 1 ? 'clinic' : 'clinics'
  }), and ${m.publicAmenitiesCount} bus stops/shelters (${m.busStopCount} bus stops, ${m.shelterCount} shelters) within ${corridorRadiusMeters} m`;

  const lightingText =
    m.streetlightCount !== null
      ? m.streetlightCount > 0
        ? `${m.streetlightCount} mapped streetlight ${
            m.streetlightCount === 1 ? 'node was' : 'nodes were'
          } found within ${corridorRadiusMeters} m${
            travelMode === 'night'
              ? ' (given higher weight in Night Mode)'
              : ''
          }. Incomplete OSM streetlight mapping does not establish actual nighttime lighting.`
        : `Zero streetlight nodes are mapped in OpenStreetMap within ${corridorRadiusMeters} m (Unknown lighting — incomplete OSM data does not mean dark or unsafe).`
      : `Streetlight coverage is Unknown (${
          overpassResult?.streetlightsOmittedReason ||
          'streetlight node data unavailable'
        }).`;

  const missingItems = [];
  if (m.policeCount === 0) missingItems.push('mapped police stations (Unknown)');
  if (m.medicalCount === 0) {
    missingItems.push('mapped hospitals & clinics (Unknown)');
  }
  if (!m.streetlightCount) {
    missingItems.push('complete streetlight mapping (Unknown)');
  }
  missingItems.push('live operating hours and street activity');

  let selectionParagraph = '';
  if (routes.length === 1) {
    selectionParagraph = `OSRM returned 1 valid drivable route (${recommended.distanceLabel}, est. ${recommended.durationLabel}); no alternative routes were available from OSRM. Along this corridor, OpenStreetMap records ${facilityDetails}.`;
  } else if (isAlsoShortest) {
    selectionParagraph = `Selected under ${modeLabel} because ${recommended.shortName} combines the shortest distance (${recommended.distanceLabel}, est. ${recommended.durationLabel}) with the highest Experimental Geographic Support Score (${recommended.experimentalSupportScore}/100). OpenStreetMap records ${facilityDetails}.`;
  } else {
    const distDiff =
      extraMeters > 50
        ? `${formatDistance(extraMeters)} additional distance`
        : 'negligible distance difference';
    const timeDiff =
      extraSeconds >= 60
        ? ` and ~${formatDuration(extraSeconds)} additional travel time`
        : '';

    selectionParagraph = `Selected under ${modeLabel} because ${recommended.shortName} achieves a higher Experimental Geographic Support Score (${recommended.experimentalSupportScore}/100 vs ${shortest.experimentalSupportScore}/100 on ${shortest.shortName}). It adds ${distDiff}${timeDiff} compared to ${shortest.shortName} (${shortest.distanceLabel}), while passing ${facilityDetails}.`;
  }

  const paragraphs = [
    selectionParagraph,
    `Streetlight & Night Context: ${lightingText}`,
    `Missing or Unknown Evidence: ${missingItems.join(', ')}.`,
  ];

  if (activeRoute.id !== recommended.id) {
    const am = activeRoute.metrics;
    paragraphs.push(
      `Inspecting ${activeRoute.shortName} (${activeRoute.distanceLabel}, ${activeRoute.durationLabel}): ${am.policeCount} police stations, ${am.medicalCount} hospitals & clinics, ${am.publicAmenitiesCount} bus stops/shelters within ${corridorRadiusMeters} m.`
    );
  }

  return {
    headline: `Recommended Route: ${recommended.name}`,
    recommendedLabel: recommended.shortName,
    paragraphs,
    highlights: [
      `Mode: ${modeLabel}`,
      `Support Score: ${recommended.experimentalSupportScore}/100 (Experimental)`,
      `Police: ${m.policeCount} | Medical: ${m.medicalCount}`,
      overpassResult?.fromCache ? 'Overpass: Cached Data' : `Coverage: ${m.dataCoverage}`,
    ],
    disclaimer:
      'OpenStreetMap mapped evidence only — not a guarantee of personal safety. Missing map data means Unknown, not Unsafe.',
    engineMeta,
  };
}
