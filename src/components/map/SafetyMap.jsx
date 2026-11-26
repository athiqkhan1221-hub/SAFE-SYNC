import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Layers, Maximize2, Moon, Sun } from 'lucide-react';
import { ENV } from '../../config/env.js';
import { MapLegend } from './MapLegend.jsx';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createEndpointIcon(kind) {
  const isStart = kind === 'start';
  const svg = isStart
    ? `<svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
         <circle cx="14" cy="14" r="12" fill="#1558C9" fill-opacity="0.28"/>
         <circle cx="14" cy="14" r="7" fill="#1558C9" stroke="#F3F7FF" stroke-width="2.5"/>
       </svg>`
    : `<svg width="30" height="30" viewBox="0 0 30 30" fill="none" xmlns="http://www.w3.org/2000/svg">
         <circle cx="15" cy="15" r="13" fill="#1558C9" fill-opacity="0.32"/>
         <circle cx="15" cy="15" r="7.5" fill="#F3F7FF" stroke="#1558C9" stroke-width="3"/>
         <circle cx="15" cy="15" r="2.5" fill="#030407"/>
       </svg>`;

  return L.divIcon({
    className: 'saferoute-marker-icon',
    html: svg,
    iconSize: isStart ? [28, 28] : [30, 30],
    iconAnchor: isStart ? [14, 14] : [15, 15],
  });
}

function createFacilityIcon(category) {
  const configs = {
    police: {
      bg: '#1558c9',
      border: '#f3f7ff',
      inner:
        '<path d="M12 5L17 7.2V11.5C17 15 14.8 17.8 12 18.8C9.2 17.8 7 15 7 11.5V7.2L12 5Z" fill="#F3F7FF"/>',
    },
    hospital: {
      bg: '#070b14',
      border: '#f3f7ff',
      inner:
        '<path d="M10.5 7H13.5V10.5H17V13.5H13.5V17H10.5V13.5H7V10.5H10.5V7Z" fill="#7AA8F5"/>',
    },
    clinic: {
      bg: '#0b1833',
      border: '#7aa8f5',
      inner:
        '<circle cx="12" cy="12" r="4" fill="#F3F7FF"/><circle cx="12" cy="12" r="1.8" fill="#1558C9"/>',
    },
    bus_stop: {
      bg: '#0e3a87',
      border: '#c8dcff',
      inner:
        '<rect x="7.8" y="6.8" width="8.4" height="9.4" rx="1.8" stroke="#F3F7FF" stroke-width="1.5"/><line x1="7.8" y1="11.8" x2="16.2" y2="11.8" stroke="#F3F7FF" stroke-width="1.3"/><circle cx="9.8" cy="14.2" r="0.9" fill="#F3F7FF"/><circle cx="14.2" cy="14.2" r="0.9" fill="#F3F7FF"/>',
    },
    shelter: {
      bg: '#030407',
      border: '#7aa8f5',
      inner:
        '<path d="M6.5 12L12 7L17.5 12H15.5V16.5H8.5V12H6.5Z" fill="#7AA8F5"/>',
    },
  };

  const cfg = configs[category] || configs.shelter;
  const html = `
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 3px 8px rgba(3,4,7,0.9))">
      <circle cx="12" cy="12" r="10.5" fill="${cfg.bg}" stroke="${cfg.border}" stroke-width="1.6"/>
      ${cfg.inner}
    </svg>
  `;

  return L.divIcon({
    className: 'saferoute-marker-icon',
    html,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -11],
  });
}

function buildFacilityPopupHtml(item, selectedRouteId) {
  const details = [];
  if (item.openingHours) {
    details.push(`Mapped hours: ${escapeHtml(item.openingHours)}`);
  } else {
    details.push('Operating hours: Unknown (not mapped in OSM)');
  }
  if (Array.isArray(item.extraInfo) && item.extraInfo.length > 0) {
    details.push(...item.extraInfo.slice(0, 3).map(escapeHtml));
  }

  const distToSelected = item.routeDistances?.[selectedRouteId];
  const distanceLabel =
    typeof distToSelected === 'number'
      ? `~${distToSelected} m from selected route`
      : `~${item.minDistanceFromCorridorMeters ?? item.distanceFromRouteMeters ?? 0} m from alternative route`;

  return `
    <div style="min-width:190px;font-size:12px;line-height:1.4;">
      <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.12em;color:#7aa8f5;">
        ${escapeHtml(item.subType)}
      </div>
      <div style="font-weight:600;color:#f3f7ff;margin-top:2px;">
        ${escapeHtml(item.name)}
      </div>
      <div style="font-size:11px;color:#c8dcff;margin-top:3px;">
        ${escapeHtml(distanceLabel)}
      </div>
      <div style="font-size:10px;color:#9eb5de;margin-top:5px;">
        ${details.join('<br/>')}
      </div>
      <div style="margin-top:6px;padding-top:5px;border-top:1px solid rgba(21,88,201,0.3);font-size:10px;">
        <a href="${escapeHtml(item.osmUrl)}" target="_blank" rel="noopener noreferrer" style="color:#7aa8f5;text-decoration:underline;">
          OSM Ref: ${escapeHtml(item.osmRef)}
        </a>
      </div>
    </div>
  `;
}

// Distinct blue-palette styles for alternative routes
const ALT_ROUTE_STYLES = [
  { color: '#3c7be4', weight: 4.5, opacity: 0.56, dashArray: '10 6' },
  { color: '#1558c9', weight: 4.5, opacity: 0.6, dashArray: '4 7' },
  { color: '#5d97f2', weight: 4, opacity: 0.52, dashArray: '12 5 3 5' },
];

export function SafetyMap({
  startLocation,
  destination,
  routes,
  corridorFacilities = [],
  selectedRouteId,
  focusCategory = null,
  userPosition = null,
  followUser = false,
  onSelectRoute,
  loadingStage,
  overpassResult,
  compact = false,
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const routesLayerRef = useRef(null);
  const endpointsLayerRef = useRef(null);
  const facilitiesLayerRef = useRef(null);
  const userLayerRef = useRef(null);
  const selectedRouteRef = useRef(selectedRouteId);

  const [midnightTiles, setMidnightTiles] = useState(true);
  const [showLegend, setShowLegend] = useState(true);
  const [layerOverrideState, setLayerOverrideState] = useState({
    forFocus: focusCategory,
    layers: null,
  });

  const visibleLayers = useMemo(() => {
    if (
      layerOverrideState.layers &&
      layerOverrideState.forFocus === focusCategory
    ) {
      return layerOverrideState.layers;
    }
    if (!focusCategory || focusCategory === 'all') {
      return {
        police: true,
        hospital: true,
        clinic: true,
        streetlight: true,
        bus_stop: true,
        shelter: true,
      };
    }
    return {
      police: focusCategory === 'police',
      hospital: focusCategory === 'hospital',
      clinic: focusCategory === 'clinic' || focusCategory === 'hospital',
      streetlight: focusCategory === 'streetlight',
      bus_stop: focusCategory === 'bus_stop',
      shelter: focusCategory === 'shelter',
    };
  }, [layerOverrideState, focusCategory]);

  useEffect(() => {
    selectedRouteRef.current = selectedRouteId;
  }, [selectedRouteId]);

  const selectedRoute = useMemo(() => {
    if (!routes || routes.length === 0) return null;
    return routes.find((r) => r.id === selectedRouteId) || routes[0];
  }, [routes, selectedRouteId]);

  // Display corridor totals in legend independent of route selection
  const facilityCounts = useMemo(() => {
    if (!corridorFacilities || corridorFacilities.length === 0) {
      if (!selectedRoute?.metrics) return null;
      return {
        police: selectedRoute.metrics.policeCount,
        hospital: selectedRoute.metrics.hospitalCount,
        clinic: selectedRoute.metrics.clinicCount,
        streetlight: selectedRoute.metrics.streetlightCount,
        bus_stop: selectedRoute.metrics.busStopCount,
        shelter: selectedRoute.metrics.shelterCount,
      };
    }

    const counts = {
      police: 0,
      hospital: 0,
      clinic: 0,
      streetlight: 0,
      bus_stop: 0,
      shelter: 0,
    };
    for (const item of corridorFacilities) {
      if (item.category in counts) counts[item.category] += 1;
    }
    return counts;
  }, [corridorFacilities, selectedRoute]);

  const toggleLayer = useCallback(
    (key) => {
      setLayerOverrideState({
        forFocus: focusCategory,
        layers: { ...visibleLayers, [key]: !visibleLayers[key] },
      });
    },
    [visibleLayers, focusCategory]
  );

  const fitMapToContext = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;

    if (selectedRoute?.coordinates?.length > 1) {
      map.fitBounds(L.latLngBounds(selectedRoute.coordinates), {
        padding: [48, 48],
        maxZoom: 16,
      });
      return;
    }

    if (routes && routes.length > 0) {
      const allCoords = routes.flatMap((r) => r.coordinates || []);
      if (allCoords.length > 1) {
        map.fitBounds(L.latLngBounds(allCoords), {
          padding: [48, 48],
          maxZoom: 16,
        });
        return;
      }
    }

    if (startLocation && destination) {
      map.fitBounds(
        L.latLngBounds(
          [startLocation.lat, startLocation.lng],
          [destination.lat, destination.lng]
        ),
        { padding: [64, 64], maxZoom: 14 }
      );
      return;
    }

    const single = startLocation || destination;
    if (single) {
      map.setView([single.lat, single.lng], 13, { animate: true });
    }
  }, [selectedRoute, routes, startLocation, destination]);

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: [20, 0],
      zoom: 2,
      zoomControl: false,
      worldCopyJump: true,
    });

    L.control.zoom({ position: 'topright' }).addTo(map);

    L.tileLayer(ENV.OSM_TILE_URL, {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    routesLayerRef.current = L.layerGroup().addTo(map);
    facilitiesLayerRef.current = L.layerGroup().addTo(map);
    endpointsLayerRef.current = L.layerGroup().addTo(map);
    userLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      routesLayerRef.current = null;
      facilitiesLayerRef.current = null;
      endpointsLayerRef.current = null;
      userLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = endpointsLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (startLocation) {
      L.marker([startLocation.lat, startLocation.lng], {
        icon: createEndpointIcon('start'),
        zIndexOffset: 900,
      })
        .bindPopup(
          `<div class="text-xs"><strong class="text-[#7aa8f5]">Starting Location</strong><p class="mt-1 text-[#f3f7ff]">${escapeHtml(
            startLocation.label || startLocation.shortLabel
          )}</p></div>`
        )
        .addTo(layer);
    }

    if (destination) {
      L.marker([destination.lat, destination.lng], {
        icon: createEndpointIcon('destination'),
        zIndexOffset: 950,
      })
        .bindPopup(
          `<div class="text-xs"><strong class="text-[#f3f7ff]">Destination</strong><p class="mt-1 text-[#c8dcff]">${escapeHtml(
            destination.label || destination.shortLabel
          )}</p></div>`
        )
        .addTo(layer);
    }
  }, [startLocation, destination]);

  useEffect(() => {
    const layer = routesLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (!routes || routes.length === 0) return;

    const ordered = [...routes].sort((a, b) => {
      if (a.id === selectedRoute?.id) return 1;
      if (b.id === selectedRoute?.id) return -1;
      return 0;
    });

    for (const route of ordered) {
      if (!route.coordinates || route.coordinates.length < 2) continue;
      const isSelected = route.id === selectedRoute?.id;
      const altStyle =
        ALT_ROUTE_STYLES[route.index % ALT_ROUTE_STYLES.length];

      if (isSelected) {
        L.polyline(route.coordinates, {
          color: '#1558c9',
          weight: 12,
          opacity: 0.3,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }).addTo(layer);
      }

      const line = L.polyline(route.coordinates, {
        color: isSelected ? '#7aa8f5' : altStyle.color,
        weight: isSelected ? 5.5 : altStyle.weight,
        opacity: isSelected ? 0.96 : altStyle.opacity,
        dashArray: isSelected ? undefined : altStyle.dashArray,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(layer);

      line.on('click', () => {
        onSelectRoute(route.id);
      });

      line.bindTooltip(
        `<div style="font-size:11px"><strong>${escapeHtml(
          route.shortName
        )}</strong> &middot; ${escapeHtml(
          route.distanceLabel || ''
        )} (${escapeHtml(route.durationLabel || '')})</div>`,
        { sticky: true }
      );
    }
  }, [routes, selectedRoute, onSelectRoute]);

  /**
   * Marker visibility depends ONLY on corridorFacilities and visibleLayers,
   * making markers completely independent of route selection and loading transitions.
   */
  useEffect(() => {
    const layer = facilitiesLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (!corridorFacilities || corridorFacilities.length === 0) return;

    let lampCount = 0;
    for (const item of corridorFacilities) {
      if (!visibleLayers[item.category]) continue;

      if (item.category === 'streetlight') {
        if (lampCount >= 260) continue;
        lampCount += 1;
        L.circleMarker([item.lat, item.lng], {
          radius: 4,
          color: '#1558c9',
          weight: 1.2,
          fillColor: '#7aa8f5',
          fillOpacity: 0.82,
        })
          .bindPopup(() =>
            buildFacilityPopupHtml(item, selectedRouteRef.current)
          )
          .addTo(layer);
      } else {
        const marker = L.marker([item.lat, item.lng], {
          icon: createFacilityIcon(item.category),
          zIndexOffset:
            item.category === 'police' || item.category === 'hospital'
              ? 500
              : 250,
        });

        marker.bindPopup(() =>
          buildFacilityPopupHtml(item, selectedRouteRef.current)
        );
        marker.addTo(layer);
      }
    }
  }, [corridorFacilities, visibleLayers]);

  // Render live GPS user marker + accuracy halo cleanly without duplicates
  useEffect(() => {
    const layer = userLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();

    if (!userPosition || typeof userPosition.lat !== 'number') return;

    if (userPosition.accuracy && userPosition.accuracy > 0) {
      L.circle([userPosition.lat, userPosition.lng], {
        radius: Math.min(250, userPosition.accuracy),
        color: '#1558c9',
        weight: 1,
        fillColor: '#7aa8f5',
        fillOpacity: 0.16,
        interactive: false,
      }).addTo(layer);
    }

    const gpsIcon = L.divIcon({
      className: 'saferoute-marker-icon',
      html: `<svg width="26" height="26" viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="13" cy="13" r="11" fill="#1558C9" fill-opacity="0.32"/>
        <circle cx="13" cy="13" r="6.5" fill="#7AA8F5" stroke="#F3F7FF" stroke-width="2.5"/>
      </svg>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });

    L.marker([userPosition.lat, userPosition.lng], {
      icon: gpsIcon,
      zIndexOffset: 1200,
    })
      .bindPopup(
        `<div class="text-xs"><strong class="text-[#7aa8f5]">Your Live GPS Position</strong><p class="mt-1 text-[#f3f7ff]">${userPosition.lat.toFixed(
          5
        )}, ${userPosition.lng.toFixed(5)}</p></div>`
      )
      .addTo(layer);

    if (followUser) {
      const targetZoom = Math.max(map.getZoom(), 16);
      map.setView([userPosition.lat, userPosition.lng], targetZoom, {
        animate: true,
      });
    }
  }, [userPosition, followUser]);

  useEffect(() => {
    if (!followUser || !userPosition) {
      fitMapToContext();
    }
  }, [fitMapToContext, followUser, userPosition]);

  const statusPill = useMemo(() => {
    if (loadingStage === 'routing') {
      return 'Loading: Retrieving OSRM routes...';
    }
    if (loadingStage === 'auditing') {
      return 'Loading: Querying Overpass facilities...';
    }
    if (!overpassResult) return null;
    if (overpassResult.fromCache) {
      return `Cached Data (${corridorFacilities.length} in corridor)`;
    }
    if (overpassResult.status === 'success') {
      return `Success (${corridorFacilities.length} mapped in corridor)`;
    }
    if (overpassResult.status === 'no_mapped_results') {
      return 'No mapped results (0 in OSM)';
    }
    if (overpassResult.status === 'timeout') {
      return 'Timeout (Overpass did not respond)';
    }
    if (overpassResult.status === 'api_unavailable') {
      return 'API unavailable (Overpass failed)';
    }
    return null;
  }, [loadingStage, overpassResult, corridorFacilities.length]);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-[#1558c9]/35 bg-[#030407] shadow-[0_18px_50px_rgba(3,4,7,0.85)] ${
        compact
          ? 'h-[320px] sm:h-[380px]'
          : 'h-[420px] sm:h-[520px] lg:h-[640px]'
      }`}
    >
      <div
        ref={mapContainerRef}
        className={`h-full w-full ${midnightTiles ? 'leaflet-tile-midnight' : ''}`}
      />

      {/* Top-Left Map Controls */}
      <div className="pointer-events-none absolute left-3 top-3 z-[400] flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setMidnightTiles((v) => !v)}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-[#1558c9]/45 bg-[#030407]/90 px-3 py-1.5 text-xs font-medium text-[#c8dcff] backdrop-blur-md transition-colors hover:border-[#1558c9] hover:text-white"
        >
          {midnightTiles ? (
            <>
              <Sun className="h-3.5 w-3.5 text-[#7aa8f5]" />
              <span>Standard OSM</span>
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5 text-[#7aa8f5]" />
              <span>Midnight OSM</span>
            </>
          )}
        </button>

        {(routes?.length > 0 || startLocation || destination) && (
          <button
            type="button"
            onClick={fitMapToContext}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-[#1558c9]/45 bg-[#030407]/90 px-3 py-1.5 text-xs font-medium text-[#c8dcff] backdrop-blur-md transition-colors hover:border-[#1558c9] hover:text-white"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[#7aa8f5]" />
            <span>Fit Route</span>
          </button>
        )}

        {userPosition && (
          <button
            type="button"
            onClick={() => {
              const map = mapRef.current;
              if (map) {
                map.setView([userPosition.lat, userPosition.lng], 16, {
                  animate: true,
                });
              }
            }}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-[#1558c9] bg-[#1558c9]/25 px-3 py-1.5 text-xs font-medium text-[#f3f7ff] backdrop-blur-md transition-colors hover:bg-[#1558c9]"
          >
            <Crosshair className="h-3.5 w-3.5 text-[#7aa8f5]" />
            <span>Me</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowLegend((v) => !v)}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-[#1558c9]/45 bg-[#030407]/90 px-3 py-1.5 text-xs font-medium text-[#c8dcff] backdrop-blur-md transition-colors hover:border-[#1558c9] hover:text-white"
        >
          <Layers className="h-3.5 w-3.5 text-[#7aa8f5]" />
          <span>{showLegend ? 'Hide Legend' : 'Legend'}</span>
        </button>
      </div>

      {/* Distinct Status Pill */}
      {statusPill && (
        <div className="pointer-events-none absolute left-3 top-14 z-[400] rounded-full border border-[#1558c9]/60 bg-[#030407]/92 px-3.5 py-1 text-[11px] font-medium text-[#f3f7ff] shadow-lg backdrop-blur-md sm:left-auto sm:right-14 sm:top-3">
          {statusPill}
        </div>
      )}

      {/* Bottom-Left Interactive Map Legend */}
      {showLegend && (
        <div className="pointer-events-auto absolute bottom-3 left-3 right-3 z-[400] sm:right-auto sm:max-w-lg">
          <MapLegend
            visibleLayers={visibleLayers}
            onToggleLayer={toggleLayer}
            counts={facilityCounts}
          />
        </div>
      )}
    </div>
  );
}
