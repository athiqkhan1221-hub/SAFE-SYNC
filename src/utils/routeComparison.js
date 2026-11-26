import { ENV } from '../config/env.js';
import {
  formatDistance,
  formatDuration,
  pointToPolylineDistanceMeters,
} from './geoUtils.js';

const CORRIDOR_RADIUS_METERS = ENV.CORRIDOR_RADIUS_METERS || 300;

/**
 * Match deduplicated Overpass geographic observations within 300m of a
 * specific route's actual polyline geometry and compute corridor metrics.
 */
export function analyzeRouteCorridor(route, overpassResult) {
  const facilities = overpassResult?.facilities || [];
  const streetlightsQueried = Boolean(overpassResult?.streetlightsQueried);
  const overpassOk =
    overpassResult?.status === 'success' ||
    overpassResult?.status === 'no_mapped_results';

  const matched = {
    police: [],
    hospital: [],
    clinic: [],
    streetlight: [],
    bus_stop: [],
    shelter: [],
  };

  const seenPerRoute = new Set();

  if (overpassOk) {
    for (const facility of facilities) {
      if (seenPerRoute.has(facility.id)) continue;

      const dist = pointToPolylineDistanceMeters(
        facility.lat,
        facility.lng,
        route.coordinates
      );

      if (dist <= CORRIDOR_RADIUS_METERS) {
        seenPerRoute.add(facility.id);
        matched[facility.category]?.push({
          ...facility,
          distanceFromRouteMeters: Math.round(dist),
        });
      }
    }
  }

  const policeCount = overpassOk ? matched.police.length : null;
  const hospitalCount = overpassOk ? matched.hospital.length : null;
  const clinicCount = overpassOk ? matched.clinic.length : null;
  const medicalCount = overpassOk
    ? (hospitalCount || 0) + (clinicCount || 0)
    : null;
  const busStopCount = overpassOk ? matched.bus_stop.length : null;
  const shelterCount = overpassOk ? matched.shelter.length : null;
  const streetlightCount =
    overpassOk && streetlightsQueried ? matched.streetlight.length : null;

  const publicAmenitiesCount = overpassOk
    ? (busStopCount || 0) + (shelterCount || 0)
    : null;

  const totalMappedFacilities = overpassOk
    ? (policeCount || 0) +
      (hospitalCount || 0) +
      (clinicCount || 0) +
      (busStopCount || 0) +
      (shelterCount || 0)
    : null;

  const namedRoadPercent = Math.round((route.namedRoadRatio || 0) * 100);

  let dataCoverage = 'Unknown';
  if (overpassOk) {
    const categoriesPresent = [
      (policeCount || 0) > 0,
      (medicalCount || 0) > 0,
      (publicAmenitiesCount || 0) > 0,
      (streetlightCount || 0) > 0,
    ].filter(Boolean).length;

    if (categoriesPresent >= 3 && namedRoadPercent >= 70) {
      dataCoverage = 'High';
    } else if (categoriesPresent >= 2 || totalMappedFacilities >= 3) {
      dataCoverage = 'Moderate';
    } else if (totalMappedFacilities > 0 || (streetlightCount || 0) > 0) {
      dataCoverage = 'Limited';
    } else {
      dataCoverage = 'Unknown (0 mapped)';
    }
  }

  const limitations = [];
  if (!overpassOk) {
    limitations.push(
      overpassResult?.errorMessage ||
        'OpenStreetMap Overpass facility data is currently unavailable (status: Unknown).'
    );
  } else {
    if (policeCount === 0) {
      limitations.push(
        `Police stations within ${CORRIDOR_RADIUS_METERS} m: 0 mapped in OSM (Unknown whether unmapped stations exist).`
      );
    }
    if (medicalCount === 0) {
      limitations.push(
        `Hospitals & clinics within ${CORRIDOR_RADIUS_METERS} m: 0 mapped in OSM (Unknown).`
      );
    }
    if (!streetlightsQueried) {
      limitations.push(
        `Streetlights: Unknown (${
          overpassResult?.streetlightsOmittedReason ||
          'Streetlight node data was not available for this query.'
        })`
      );
    } else if (streetlightCount === 0) {
      limitations.push(
        `Streetlights within ${CORRIDOR_RADIUS_METERS} m: 0 mapped in OSM (Unknown — missing OSM data does not mean unlit or unsafe).`
      );
    }
    if (namedRoadPercent < 60) {
      limitations.push(
        'Partial road-name metadata in OpenStreetMap along segments of this route.'
      );
    }
  }

  limitations.push(
    'OpenStreetMap mapped evidence only — missing map data means Unknown, never Unsafe, and does not guarantee personal safety.'
  );

  return {
    ...route,
    corridorRadiusMeters: CORRIDOR_RADIUS_METERS,
    distanceLabel: formatDistance(route.distanceMeters),
    durationLabel: formatDuration(route.durationSeconds),
    metrics: {
      policeCount,
      hospitalCount,
      clinicCount,
      medicalCount,
      streetlightCount,
      busStopCount,
      shelterCount,
      publicAmenitiesCount,
      totalMappedFacilities,
      namedRoadPercent,
      dataCoverage,
    },
    matchedFacilities: matched,
    limitations,
  };
}

/**
 * Build a deduplicated list of all facilities within 300m of at least one
 * returned route so map markers remain stable regardless of selected route.
 */
export function buildCorridorFacilityUnion(analyzedRoutes) {
  const byId = new Map();
  for (const route of analyzedRoutes || []) {
    const matched = route.matchedFacilities || {};
    for (const category of Object.keys(matched)) {
      for (const item of matched[category] || []) {
        const existing = byId.get(item.id);
        if (!existing) {
          byId.set(item.id, {
            ...item,
            routeDistances: { [route.id]: item.distanceFromRouteMeters },
            minDistanceFromCorridorMeters: item.distanceFromRouteMeters,
          });
        } else {
          existing.routeDistances[route.id] = item.distanceFromRouteMeters;
          if (
            item.distanceFromRouteMeters <
            existing.minDistanceFromCorridorMeters
          ) {
            existing.minDistanceFromCorridorMeters =
              item.distanceFromRouteMeters;
          }
        }
      }
    }
  }
  return Array.from(byId.values());
}

/**
 * Compare routes based on retrieved OSM observations and route metrics.
 * Does not fabricate data or force a recommendation when Overpass fails
 * or insufficient geographic evidence exists.
 */
export function compareAnalyzedRoutes(
  rawRoutes,
  overpassResult,
  travelMode = 'night'
) {
  if (!Array.isArray(rawRoutes) || rawRoutes.length === 0) {
    return {
      routes: [],
      corridorFacilities: [],
      recommendedRouteId: null,
      shortestRouteId: null,
      hasSufficientData: false,
      overpassStatus: overpassResult?.status || 'idle',
      overpassFailed: false,
      corridorRadiusMeters: CORRIDOR_RADIUS_METERS,
      formulaExplanation: null,
      insufficiencyReason:
        'Insufficient geographic information to make a reliable safety comparison.',
    };
  }

  const analyzed = rawRoutes.map((route) =>
    analyzeRouteCorridor(route, overpassResult)
  );
  const corridorFacilities = buildCorridorFacilityUnion(analyzed);

  let shortestRoute = analyzed[0];
  for (const r of analyzed) {
    if (r.distanceMeters < shortestRoute.distanceMeters) {
      shortestRoute = r;
    }
  }

  const overpassStatus = overpassResult?.status || 'idle';
  const overpassOk =
    overpassStatus === 'success' || overpassStatus === 'no_mapped_results';
  const overpassFailed =
    overpassStatus === 'timeout' || overpassStatus === 'api_unavailable';

  const anyFacilitiesAcrossRoutes =
    overpassOk &&
    analyzed.some(
      (r) =>
        (r.metrics.totalMappedFacilities || 0) > 0 ||
        (r.metrics.streetlightCount || 0) > 0
    );

  const hasSufficientData = overpassOk && anyFacilitiesAcrossRoutes;

  if (!hasSufficientData) {
    let insufficiencyReason =
      'Insufficient geographic information to make a reliable safety comparison.';
    if (overpassStatus === 'timeout' || overpassStatus === 'api_unavailable') {
      insufficiencyReason =
        overpassResult?.errorMessage ||
        'OpenStreetMap Overpass facility retrieval failed. Missing data is Unknown, not Unsafe.';
    } else if (overpassOk) {
      insufficiencyReason =
        'No mapped OpenStreetMap facilities were found within 300 m along these routes. Missing map data is Unknown, not Unsafe.';
    }

    return {
      routes: analyzed.map((r) => ({
        ...r,
        experimentalSupportScore: null,
        scoreBreakdown: null,
        isRecommended: false,
        isShortest: r.id === shortestRoute.id,
      })),
      corridorFacilities,
      recommendedRouteId: null,
      shortestRouteId: shortestRoute.id,
      hasSufficientData: false,
      overpassStatus,
      overpassFailed,
      corridorRadiusMeters: CORRIDOR_RADIUS_METERS,
      formulaExplanation: null,
      insufficiencyReason,
    };
  }

  const minDistance = Math.min(...analyzed.map((r) => r.distanceMeters));
  const minDuration = Math.min(...analyzed.map((r) => r.durationSeconds));
  const distanceKm = (r) => Math.max(0.5, r.distanceMeters / 1000);

  const isNight = travelMode === 'night';

  const facilityDensities = analyzed.map((r) => {
    const m = r.metrics;
    const weighted =
      (m.policeCount || 0) * (isNight ? 2.6 : 2.2) +
      (m.hospitalCount || 0) * 2.1 +
      (m.clinicCount || 0) * 1.4 +
      (m.busStopCount || 0) * (isNight ? 1.2 : 1.0) +
      (m.shelterCount || 0) * (isNight ? 1.3 : 1.0);
    return weighted / distanceKm(r);
  });

  const streetlightDensities = analyzed.map((r) =>
    r.metrics.streetlightCount !== null
      ? r.metrics.streetlightCount / distanceKm(r)
      : 0
  );

  const maxFacilityDensity = Math.max(0.001, ...facilityDensities);
  const maxStreetlightDensity = Math.max(0.001, ...streetlightDensities);
  const hasAnyStreetlights = analyzed.some(
    (r) => (r.metrics.streetlightCount || 0) > 0
  );

  const weights = hasAnyStreetlights
    ? isNight
      ? { facilities: 40, streetlights: 28, efficiency: 18, completeness: 14 }
      : { facilities: 44, streetlights: 12, efficiency: 30, completeness: 14 }
    : isNight
      ? { facilities: 52, streetlights: 0, efficiency: 26, completeness: 22 }
      : { facilities: 48, streetlights: 0, efficiency: 34, completeness: 18 };

  const formulaExplanation = hasAnyStreetlights
    ? `Experimental Geographic Support Score (${
        isNight ? 'Night' : 'Day'
      } Mode) = ${weights.facilities}% Mapped Facility Density (Police, Hospitals, Clinics, Bus Stops, Shelters within ${CORRIDOR_RADIUS_METERS} m) + ${weights.streetlights}% Mapped Streetlight Density + ${weights.efficiency}% Distance/Time Efficiency + ${weights.completeness}% OSM Data Coverage. Not a crime-risk probability.`
    : `Experimental Geographic Support Score (${
        isNight ? 'Night' : 'Day'
      } Mode) = ${weights.facilities}% Mapped Facility Density (Police, Hospitals, Clinics, Bus Stops, Shelters within ${CORRIDOR_RADIUS_METERS} m) + ${weights.efficiency}% Distance/Time Efficiency + ${weights.completeness}% OSM Data Coverage (streetlights Unknown/unmapped). Not a crime-risk probability.`;

  const scored = analyzed.map((route, idx) => {
    const facilityRatio = facilityDensities[idx] / maxFacilityDensity;
    const streetlightRatio = hasAnyStreetlights
      ? streetlightDensities[idx] / maxStreetlightDensity
      : 0;

    const distRatio = minDistance / Math.max(1, route.distanceMeters);
    const durRatio = minDuration / Math.max(1, route.durationSeconds);
    const efficiencyRatio = distRatio * 0.5 + durRatio * 0.5;

    const m = route.metrics;
    const categoryPresenceCount = [
      (m.policeCount || 0) > 0,
      (m.hospitalCount || 0) > 0,
      (m.clinicCount || 0) > 0,
      (m.publicAmenitiesCount || 0) > 0,
    ].filter(Boolean).length;

    const completenessRatio =
      (route.namedRoadRatio || 0) * 0.45 + (categoryPresenceCount / 4) * 0.55;

    const facilityPts = facilityRatio * weights.facilities;
    const streetlightPts = streetlightRatio * weights.streetlights;
    const efficiencyPts = efficiencyRatio * weights.efficiency;
    const completenessPts = completenessRatio * weights.completeness;

    const totalScore = Math.round(
      Math.min(
        98,
        Math.max(12, facilityPts + streetlightPts + efficiencyPts + completenessPts)
      )
    );

    return {
      ...route,
      experimentalSupportScore: totalScore,
      scoreBreakdown: {
        facilityPts: Math.round(facilityPts),
        streetlightPts: Math.round(streetlightPts),
        efficiencyPts: Math.round(efficiencyPts),
        completenessPts: Math.round(completenessPts),
        weights,
      },
      isShortest: route.id === shortestRoute.id,
    };
  });

  let recommended = scored[0];
  for (const r of scored) {
    if (r.experimentalSupportScore > recommended.experimentalSupportScore) {
      recommended = r;
    }
  }

  const finalRoutes = scored.map((r) => ({
    ...r,
    isRecommended: r.id === recommended.id,
  }));

  return {
    routes: finalRoutes,
    corridorFacilities,
    recommendedRouteId: recommended.id,
    shortestRouteId: shortestRoute.id,
    hasSufficientData: true,
    overpassStatus,
    overpassFailed: false,
    corridorRadiusMeters: CORRIDOR_RADIUS_METERS,
    formulaExplanation,
    insufficiencyReason: null,
  };
}
