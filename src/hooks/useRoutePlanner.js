import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchOSRMRoutes } from '../services/osrmService.js';
import { fetchGeographicSafetyData } from '../services/overpassService.js';
import { compareAnalyzedRoutes } from '../utils/routeComparison.js';
import { buildRouteExplanation } from '../services/aiExplanationService.js';

/**
 * Core orchestration hook for SafeRoute AI route calculation,
 * Overpass geographic facility auditing, comparison, and AI explanation.
 */
export function useRoutePlanner() {
  const [startLocation, setStartLocation] = useState(null);
  const [destination, setDestination] = useState(null);
  const [travelMode, setTravelMode] = useState('night'); // 'day' | 'night'

  const [rawRoutes, setRawRoutes] = useState([]);
  const [overpassResult, setOverpassResult] = useState(null);
  const [selectedRouteId, setSelectedRouteId] = useState(null);

  const [loadingStage, setLoadingStage] = useState('idle'); // 'idle' | 'routing' | 'auditing'
  const [routeError, setRouteError] = useState(null);
  const [hasSearched, setHasSearched] = useState(false);

  const abortControllerRef = useRef(null);

  const cancelOngoing = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => cancelOngoing();
  }, [cancelOngoing]);

  const calculateSafeRoutes = useCallback(
    async (overrideStart = null, overrideDest = null) => {
      const start = overrideStart || startLocation;
      const dest = overrideDest || destination;

      if (!start || !dest) {
        setRouteError(
          'Please select both a starting location and a destination from the search suggestions or GPS.'
        );
        return;
      }

      cancelOngoing();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setHasSearched(true);
      setRouteError(null);
      setLoadingStage('routing');
      setRawRoutes([]);
      setOverpassResult(null);
      setSelectedRouteId(null);

      try {
        const routes = await fetchOSRMRoutes(start, dest, {
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;
        setRawRoutes(routes);
        setLoadingStage('auditing');

        const geoData = await fetchGeographicSafetyData(routes, {
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;
        setOverpassResult(geoData);
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setRouteError(
          err?.message ||
            'An unexpected error occurred while calculating routes.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingStage('idle');
        }
      }
    },
    [startLocation, destination, cancelOngoing]
  );

  // Retry only the Overpass audit without re-fetching OSRM
  const retryFacilityAudit = useCallback(async () => {
    if (!rawRoutes.length) return;
    cancelOngoing();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoadingStage('auditing');
    try {
      const geoData = await fetchGeographicSafetyData(rawRoutes, {
        signal: controller.signal,
        bypassCache: true,
      });
      if (controller.signal.aborted) return;
      setOverpassResult(geoData);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      console.error('[SafeRoute Planner] Overpass retry failed:', err);
    } finally {
      if (!controller.signal.aborted) {
        setLoadingStage('idle');
      }
    }
  }, [rawRoutes, cancelOngoing]);

  const comparison = useMemo(() => {
    if (!rawRoutes.length) {
      return {
        routes: [],
        corridorFacilities: [],
        recommendedRouteId: null,
        shortestRouteId: null,
        hasSufficientData: false,
        overpassStatus: overpassResult?.status || 'idle',
        overpassFailed: false,
        corridorRadiusMeters: 300,
        formulaExplanation: null,
        insufficiencyReason: null,
      };
    }
    return compareAnalyzedRoutes(rawRoutes, overpassResult, travelMode);
  }, [rawRoutes, overpassResult, travelMode]);

  const effectiveSelectedRouteId = useMemo(() => {
    if (!comparison.routes.length) return null;
    if (
      selectedRouteId &&
      comparison.routes.some((r) => r.id === selectedRouteId)
    ) {
      return selectedRouteId;
    }
    return comparison.recommendedRouteId || comparison.routes[0]?.id || null;
  }, [comparison.routes, comparison.recommendedRouteId, selectedRouteId]);

  const explanation = useMemo(() => {
    if (loadingStage !== 'idle' || !comparison.routes.length) return null;
    return buildRouteExplanation({
      comparison,
      selectedRouteId: effectiveSelectedRouteId,
      travelMode,
      overpassResult,
    });
  }, [
    loadingStage,
    comparison,
    effectiveSelectedRouteId,
    travelMode,
    overpassResult,
  ]);

  const swapLocations = useCallback(() => {
    setStartLocation(destination);
    setDestination(startLocation);
  }, [startLocation, destination]);

  const resetPlanner = useCallback(() => {
    cancelOngoing();
    setStartLocation(null);
    setDestination(null);
    setRawRoutes([]);
    setOverpassResult(null);
    setSelectedRouteId(null);
    setRouteError(null);
    setHasSearched(false);
    setLoadingStage('idle');
  }, [cancelOngoing]);

  return {
    startLocation,
    setStartLocation,
    destination,
    setDestination,
    travelMode,
    setTravelMode,
    selectedRouteId: effectiveSelectedRouteId,
    setSelectedRouteId,
    loadingStage,
    isLoading: loadingStage !== 'idle',
    routeError,
    setRouteError,
    hasSearched,
    overpassResult,
    comparison,
    explanation,
    calculateSafeRoutes,
    retryFacilityAudit,
    swapLocations,
    resetPlanner,
  };
}
