const EARTH_RADIUS_METERS = 6371000;

export function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle Haversine distance between two lat/lng coordinates in meters.
 */
export function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

/**
 * Fast planar-projected point-to-segment distance in meters (accurate for local corridors).
 */
export function pointToSegmentDistanceMeters(lat, lon, lat1, lon1, lat2, lon2) {
  const cosLat = Math.cos(toRadians(lat));
  const metersPerDegLat = 111132.92;
  const metersPerDegLon = 111412.84 * cosLat;

  const px = (lon - lon1) * metersPerDegLon;
  const py = (lat - lat1) * metersPerDegLat;
  const sx = (lon2 - lon1) * metersPerDegLon;
  const sy = (lat2 - lat1) * metersPerDegLat;

  const lenSq = sx * sx + sy * sy;
  if (lenSq === 0) {
    return Math.hypot(px, py);
  }

  let t = (px * sx + py * sy) / lenSq;
  t = Math.max(0, Math.min(1, t));

  const closestX = t * sx;
  const closestY = t * sy;
  return Math.hypot(px - closestX, py - closestY);
}

/**
 * Minimum distance in meters from a point to a [lat, lng] polyline.
 */
export function pointToPolylineDistanceMeters(lat, lon, polylineCoords) {
  if (!polylineCoords || polylineCoords.length === 0) return Infinity;
  if (polylineCoords.length === 1) {
    return haversineDistanceMeters(
      lat,
      lon,
      polylineCoords[0][0],
      polylineCoords[0][1]
    );
  }

  let minDist = Infinity;
  for (let i = 0; i < polylineCoords.length - 1; i++) {
    const [lat1, lon1] = polylineCoords[i];
    const [lat2, lon2] = polylineCoords[i + 1];

    // Quick bounding-box pre-filter (~0.01 deg ~ 1.1 km)
    const minLat = Math.min(lat1, lat2) - 0.01;
    const maxLat = Math.max(lat1, lat2) + 0.01;
    const minLon = Math.min(lon1, lon2) - 0.012;
    const maxLon = Math.max(lon1, lon2) + 0.012;
    if (lat < minLat || lat > maxLat || lon < minLon || lon > maxLon) {
      continue;
    }

    const d = pointToSegmentDistanceMeters(lat, lon, lat1, lon1, lat2, lon2);
    if (d < minDist) {
      minDist = d;
    }
  }

  // Fallback check if all segments were outside quick pre-filter
  if (minDist === Infinity) {
    for (let i = 0; i < polylineCoords.length - 1; i++) {
      const [lat1, lon1] = polylineCoords[i];
      const [lat2, lon2] = polylineCoords[i + 1];
      const d = pointToSegmentDistanceMeters(lat, lon, lat1, lon1, lat2, lon2);
      if (d < minDist) {
        minDist = d;
      }
    }
  }

  return minDist;
}

/**
 * Compute padded bounding box across multiple routes.
 * Returns { south, west, north, east, latSpan, lonSpan }.
 */
export function computeCombinedBoundingBox(routes, paddingDeg = 0.0045) {
  let south = Infinity;
  let west = Infinity;
  let north = -Infinity;
  let east = -Infinity;

  for (const route of routes) {
    for (const [lat, lng] of route.coordinates || []) {
      if (lat < south) south = lat;
      if (lat > north) north = lat;
      if (lng < west) west = lng;
      if (lng > east) east = lng;
    }
  }

  if (!Number.isFinite(south)) {
    return null;
  }

  south -= paddingDeg;
  west -= paddingDeg;
  north += paddingDeg;
  east += paddingDeg;

  return {
    south,
    west,
    north,
    east,
    latSpan: north - south,
    lonSpan: east - west,
  };
}

/**
 * Evenly downsample a coordinate array to at most maxPoints while keeping start & end.
 */
export function downsamplePolyline(coords, maxPoints = 20) {
  if (!coords || coords.length <= maxPoints) return coords || [];
  const result = [coords[0]];
  const step = (coords.length - 1) / (maxPoints - 1);
  for (let i = 1; i < maxPoints - 1; i++) {
    result.push(coords[Math.round(i * step)]);
  }
  result.push(coords[coords.length - 1]);
  return result;
}

export function formatDistance(meters) {
  if (typeof meters !== 'number' || !Number.isFinite(meters)) return 'Unavailable';
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  const km = meters / 1000;
  return `${km >= 100 ? km.toFixed(0) : km.toFixed(1)} km`;
}

export function formatDuration(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return 'Unavailable';
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`;
}

/**
 * Parse "lat, lng" coordinate strings if user enters coordinates directly.
 */
export function parseCoordinateInput(input) {
  if (!input || typeof input !== 'string') return null;
  const match = input
    .trim()
    .match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  ) {
    return { lat, lng };
  }
  return null;
}
