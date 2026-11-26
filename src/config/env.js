const metaEnv = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};

export const ENV = {
  OSRM_BASE_URL:
    metaEnv.VITE_OSRM_BASE_URL || 'https://router.project-osrm.org',
  OVERPASS_BASE_URL:
    metaEnv.VITE_OVERPASS_BASE_URL ||
    'https://overpass-api.de/api/interpreter',
  OVERPASS_FALLBACK_URL:
    metaEnv.VITE_OVERPASS_FALLBACK_URL ||
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  OVERPASS_TERTIARY_URL:
    metaEnv.VITE_OVERPASS_TERTIARY_URL ||
    'https://overpass.kumi.systems/api/interpreter',
  NOMINATIM_BASE_URL:
    metaEnv.VITE_NOMINATIM_BASE_URL ||
    'https://nominatim.openstreetmap.org',
  OSM_TILE_URL:
    metaEnv.VITE_OSM_TILE_URL ||
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  CORRIDOR_RADIUS_METERS: Number(metaEnv.VITE_CORRIDOR_RADIUS_METERS || 300),
  // Empty string uses same-origin '/api' via Vite proxy in dev; set full URL in production if backend is on another domain
  API_BASE_URL: (metaEnv.VITE_API_BASE_URL || '').replace(/\/+$/, ''),
};
