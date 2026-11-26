import { ENV } from '../config/env.js';
import { parseCoordinateInput } from '../utils/geoUtils.js';

/**
 * Search for places globally using OpenStreetMap Nominatim.
 * Supports direct "lat, lng" coordinate input as well.
 */
export async function searchPlaces(query, { signal } = {}) {
  const trimmed = (query || '').trim();
  if (trimmed.length < 2) return [];

  const parsedCoords = parseCoordinateInput(trimmed);
  if (parsedCoords) {
    return [
      {
        id: `coord-${parsedCoords.lat}-${parsedCoords.lng}`,
        label: `${parsedCoords.lat.toFixed(5)}, ${parsedCoords.lng.toFixed(5)}`,
        shortLabel: `${parsedCoords.lat.toFixed(4)}, ${parsedCoords.lng.toFixed(4)}`,
        lat: parsedCoords.lat,
        lng: parsedCoords.lng,
        type: 'coordinates',
      },
    ];
  }

  try {
    const url = new URL(`${ENV.NOMINATIM_BASE_URL}/search`);
    url.searchParams.set('q', trimmed);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('limit', '6');

    const response = await fetch(url.toString(), {
      signal,
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en',
      },
    });

    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data)) {
        return data.map((item) => {
          const parts = (item.display_name || '')
            .split(',')
            .map((p) => p.trim());
          const shortLabel =
            parts.length >= 2 ? `${parts[0]}, ${parts[1]}` : item.display_name;

          return {
            id: String(item.place_id),
            label: item.display_name,
            shortLabel: shortLabel || item.display_name,
            lat: Number(item.lat),
            lng: Number(item.lon),
            type: item.type || item.category || 'place',
          };
        });
      }
    }
    console.warn(
      `[SafeRoute Geocoding] Nominatim returned HTTP ${response.status}; trying Photon OSM fallback.`
    );
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    console.warn(
      '[SafeRoute Geocoding] Nominatim failed; trying Photon OSM fallback:',
      err?.message || err
    );
  }

  // Fallback to Komoot Photon (OpenStreetMap-based geocoder)
  const photonUrl = new URL('https://photon.komoot.io/api/');
  photonUrl.searchParams.set('q', trimmed);
  photonUrl.searchParams.set('limit', '6');
  photonUrl.searchParams.set('lang', 'en');

  const photonRes = await fetch(photonUrl.toString(), {
    signal,
    headers: { Accept: 'application/json' },
  });

  if (!photonRes.ok) {
    throw new Error(
      `Location search failed (HTTP ${photonRes.status}). Please try again or enter coordinates (lat, lng).`
    );
  }

  const photonData = await photonRes.json();
  const features = Array.isArray(photonData?.features) ? photonData.features : [];

  return features.map((feat, idx) => {
    const props = feat.properties || {};
    const [lng, lat] = feat.geometry?.coordinates || [0, 0];
    const labelParts = [
      props.name,
      props.street,
      props.city || props.county,
      props.state,
      props.country,
    ].filter(Boolean);
    const label = labelParts.join(', ') || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    const shortLabel =
      labelParts.length >= 2 ? `${labelParts[0]}, ${labelParts[1]}` : label;

    return {
      id: `photon-${props.osm_id || idx}`,
      label,
      shortLabel,
      lat: Number(lat),
      lng: Number(lng),
      type: props.osm_value || props.type || 'place',
    };
  });
}

/**
 * Reverse geocode a coordinate pair into a readable place label.
 * Falls back gracefully to coordinates if Nominatim is unavailable.
 */
export async function reverseGeocode(lat, lng, { signal } = {}) {
  const fallbackLabel = `GPS (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
  try {
    const url = new URL(`${ENV.NOMINATIM_BASE_URL}/reverse`);
    url.searchParams.set('lat', String(lat));
    url.searchParams.set('lon', String(lng));
    url.searchParams.set('format', 'jsonv2');

    const response = await fetch(url.toString(), {
      signal,
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en',
      },
    });

    if (!response.ok) {
      return {
        label: fallbackLabel,
        shortLabel: fallbackLabel,
        lat,
        lng,
      };
    }

    const data = await response.json();
    const displayName = data.display_name || fallbackLabel;
    const parts = displayName.split(',').map((p) => p.trim());
    const shortLabel =
      parts.length >= 2 ? `${parts[0]}, ${parts[1]}` : displayName;

    return {
      label: displayName,
      shortLabel,
      lat,
      lng,
    };
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    return {
      label: fallbackLabel,
      shortLabel: fallbackLabel,
      lat,
      lng,
    };
  }
}
