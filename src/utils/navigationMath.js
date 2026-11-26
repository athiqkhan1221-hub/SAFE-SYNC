import {
  haversineDistanceMeters,
  pointToPolylineDistanceMeters,
} from './geoUtils.js';

export const DEVIATION_THRESHOLD_METERS = 75;
export const ARRIVAL_RADIUS_METERS = 40;
export const RECALC_COOLDOWN_MS = 20000;

/**
 * Compute live route progress: distance off route, remaining distance along the
 * OSRM polyline, proportional remaining duration, and current/upcoming steps.
 */
export function computeRouteProgress(lat, lng, route) {
  const coords = route?.coordinates || [];
  const steps = route?.steps || [];

  if (coords.length === 0) {
    return {
      distanceToRouteMeters: Infinity,
      closestCoordIndex: 0,
      remainingDistanceMeters: route?.distanceMeters || 0,
      remainingDurationSeconds: route?.durationSeconds || 0,
      currentStepIndex: 0,
      nextStep: steps[0] || null,
      upcomingSteps: steps.slice(1, 5),
      distanceToNextStepMeters: 0,
    };
  }

  const distanceToRouteMeters = pointToPolylineDistanceMeters(lat, lng, coords);

  // Find closest coordinate index along the route polyline
  let closestIdx = 0;
  let minVertexDist = Infinity;
  for (let i = 0; i < coords.length; i++) {
    const d = haversineDistanceMeters(lat, lng, coords[i][0], coords[i][1]);
    if (d < minVertexDist) {
      minVertexDist = d;
      closestIdx = i;
    }
  }

  // Sum remaining distance along polyline from closestIdx to route end
  let remainingDistanceMeters = minVertexDist;
  for (let i = closestIdx; i < coords.length - 1; i++) {
    remainingDistanceMeters += haversineDistanceMeters(
      coords[i][0],
      coords[i][1],
      coords[i + 1][0],
      coords[i + 1][1]
    );
  }

  const totalDist = Math.max(1, route.distanceMeters || remainingDistanceMeters);
  const ratio = Math.min(1, Math.max(0, remainingDistanceMeters / totalDist));
  const remainingDurationSeconds = Math.round(
    (route.durationSeconds || 0) * ratio
  );

  // Identify closest upcoming maneuver step
  let currentStepIndex = 0;
  if (steps.length > 1) {
    let bestStepIdx = 0;
    let bestStepDist = Infinity;
    for (let i = 0; i < steps.length; i++) {
      const loc = steps[i].location;
      if (!Array.isArray(loc) || loc.length < 2) continue;
      const d = haversineDistanceMeters(lat, lng, loc[0], loc[1]);
      if (d < bestStepDist) {
        bestStepDist = d;
        bestStepIdx = i;
      }
    }
    // Advance to the next maneuver once the user passes within 40m of current step start
    if (bestStepDist <= 40 && bestStepIdx + 1 < steps.length) {
      currentStepIndex = bestStepIdx + 1;
    } else if (bestStepIdx === 0 && steps.length > 1) {
      currentStepIndex = 1;
    } else {
      currentStepIndex = bestStepIdx;
    }
  }

  const nextStep = steps[currentStepIndex] || steps[steps.length - 1] || null;
  let distanceToNextStepMeters = nextStep?.distanceMeters || 0;
  if (Array.isArray(nextStep?.location) && nextStep.location.length >= 2) {
    distanceToNextStepMeters = Math.round(
      haversineDistanceMeters(
        lat,
        lng,
        nextStep.location[0],
        nextStep.location[1]
      )
    );
  }

  return {
    distanceToRouteMeters: Math.round(distanceToRouteMeters),
    closestCoordIndex: closestIdx,
    remainingDistanceMeters: Math.round(remainingDistanceMeters),
    remainingDurationSeconds,
    currentStepIndex,
    nextStep,
    upcomingSteps: steps.slice(currentStepIndex + 1, currentStepIndex + 5),
    distanceToNextStepMeters,
  };
}

/**
 * Determine whether real GPS readings indicate genuine route deviation.
 */
export function shouldTriggerDeviation({
  distanceToRouteMeters,
  accuracyMeters = 20,
  consecutiveOffRouteCount = 0,
  lastRecalcAt = 0,
  now = Date.now(),
  thresholdMeters = DEVIATION_THRESHOLD_METERS,
}) {
  if (!Number.isFinite(distanceToRouteMeters)) return false;
  if (accuracyMeters && accuracyMeters > 100) return false;
  if (now - lastRecalcAt < RECALC_COOLDOWN_MS) return false;

  if (distanceToRouteMeters > thresholdMeters * 1.65) {
    return true;
  }
  return (
    distanceToRouteMeters > thresholdMeters && consecutiveOffRouteCount >= 2
  );
}

/**
 * Check if live GPS position is within arrival radius of destination.
 */
export function hasArrivedAtDestination(
  lat,
  lng,
  destination,
  arrivalRadiusMeters = ARRIVAL_RADIUS_METERS
) {
  if (!destination || typeof destination.lat !== 'number' || typeof destination.lng !== 'number') {
    return false;
  }
  const dist = haversineDistanceMeters(lat, lng, destination.lat, destination.lng);
  return dist <= arrivalRadiusMeters;
}

/**
 * Format a clear Web Speech API voice prompt for a maneuver and distance.
 */
export function formatVoiceInstruction(step, distanceMeters) {
  if (!step) return '';
  if (step.maneuverType === 'arrive') {
    if (distanceMeters <= ARRIVAL_RADIUS_METERS) {
      return 'You have arrived at your destination.';
    }
    return `Your destination is in ${Math.max(20, Math.round(distanceMeters / 10) * 10)} metres.`;
  }

  const rounded =
    distanceMeters >= 1000
      ? `${(distanceMeters / 1000).toFixed(1)} kilometres`
      : `${Math.max(20, Math.round(distanceMeters / 10) * 10)} metres`;

  if (
    step.maneuverType === 'continue' ||
    step.modifier === 'straight' ||
    step.maneuverType === 'depart'
  ) {
    return `Continue straight for ${rounded}.`;
  }

  const roadPart =
    step.roadName && step.roadName !== 'Unnamed road'
      ? ` onto ${step.roadName}`
      : '';

  return `${step.instruction.replace(roadPart, '')} in ${rounded}${roadPart}.`;
}
