import { useCallback, useEffect, useRef, useState } from 'react';
import { recalculateNavigationRoute } from '../services/agentApiService.js';
import { haversineDistanceMeters } from '../utils/geoUtils.js';
import {
  ARRIVAL_RADIUS_METERS,
  computeRouteProgress,
  formatVoiceInstruction,
  hasArrivedAtDestination,
  shouldTriggerDeviation,
} from '../utils/navigationMath.js';
import {
  isVoiceSupported,
  speakVoicePrompt,
  stopVoiceGuidance,
} from '../utils/voiceGuidance.js';

/**
 * Live Navigation hook backed by Browser Geolocation watchPosition,
 * Web Speech API guidance, real-time route deviation detection,
 * and OSRM+Overpass safest-route recalculation.
 */
export function useLiveNavigation({
  initialMapState,
  sessionId = '',
  onRouteRecalculated,
}) {
  const [navState, setNavState] = useState('idle'); // 'idle' | 'requesting_gps' | 'navigating' | 'recalculating' | 'arrived' | 'error'
  const [activeMapState, setActiveMapState] = useState(initialMapState || null);
  const [userPosition, setUserPosition] = useState(null);
  const [progress, setProgress] = useState(null);

  const [travelledMeters, setTravelledMeters] = useState(0);
  const [startedAt, setStartedAt] = useState(null);
  const [endedAt, setEndedAt] = useState(null);

  const [deviationWarning, setDeviationWarning] = useState(false);
  const [recalculationNotice, setRecalculationNotice] = useState(null);
  const [navError, setNavError] = useState(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [voiceEnabled, setVoiceEnabled] = useState(isVoiceSupported);

  const watchIdRef = useRef(null);
  const lastFixRef = useRef(null);
  const offRouteCountRef = useRef(0);
  const lastRecalcAtRef = useRef(0);
  const recalcInFlightRef = useRef(false);
  const lastSpokenKeyRef = useRef('');
  const activeMapStateRef = useRef(activeMapState);
  const voiceEnabledRef = useRef(voiceEnabled);

  const effectiveMapState =
    navState === 'idle' ? initialMapState || activeMapState : activeMapState;

  useEffect(() => {
    activeMapStateRef.current = effectiveMapState;
  }, [effectiveMapState]);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
    if (!voiceEnabled) {
      stopVoiceGuidance();
    }
  }, [voiceEnabled]);

  // Monitor browser online/offline state during navigation
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const clearWatcher = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearWatcher();
      stopVoiceGuidance();
    };
  }, [clearWatcher]);

  const getActiveRoute = useCallback((stateObj) => {
    const routes = stateObj?.routes || [];
    if (!routes.length) return null;
    return (
      routes.find((r) => r.id === stateObj.selectedRouteId) ||
      routes.find((r) => r.isRecommended) ||
      routes[0]
    );
  }, []);

  const maybeSpeakStep = useCallback((step, distMeters) => {
    if (!step || !voiceEnabledRef.current) return;
    // Bucket distance announcements (e.g., 500m, 200m, 80m) so voice doesn't spam every second
    const bucket =
      distMeters > 450
        ? 'far'
        : distMeters > 180
          ? 'mid'
          : distMeters > 60
            ? 'near'
            : 'now';
    const key = `${step.index}-${step.instruction}-${bucket}`;
    if (key === lastSpokenKeyRef.current) return;
    lastSpokenKeyRef.current = key;
    const phrase = formatVoiceInstruction(step, distMeters);
    speakVoicePrompt(phrase, { enabled: true });
  }, []);

  const triggerRecalculation = useCallback(
    async (lat, lng) => {
      const currentMap = activeMapStateRef.current;
      const dest = currentMap?.destination;
      if (!dest || recalcInFlightRef.current) return;

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setRecalculationNotice(
          'Internet connection lost. Unable to recalculate route until connection returns.'
        );
        return;
      }

      recalcInFlightRef.current = true;
      lastRecalcAtRef.current = Date.now();
      setNavState('recalculating');
      setRecalculationNotice(
        'Off-route detected. Recalculating safest available route...'
      );
      speakVoicePrompt('Route deviation detected. Recalculating route.', {
        enabled: voiceEnabledRef.current,
        interrupt: true,
      });

      try {
        const res = await recalculateNavigationRoute({
          currentLat: lat,
          currentLng: lng,
          destination: dest,
          travelMode: currentMap.travelMode || 'night',
          sessionId,
        });

        const raw = res.map_state;
        const normalized = {
          showMap: true,
          action: raw.action || 'fit_routes',
          startLocation: raw.start_location
            ? {
                ...raw.start_location,
                shortLabel:
                  raw.start_location.short_label ||
                  raw.start_location.label ||
                  'Current GPS',
              }
            : currentMap.startLocation,
          destination: raw.destination
            ? {
                ...raw.destination,
                shortLabel:
                  raw.destination.short_label ||
                  raw.destination.label ||
                  'Destination',
              }
            : currentMap.destination,
          routes: raw.routes || [],
          corridorFacilities: raw.corridor_facilities || [],
          selectedRouteId: raw.selected_route_id || null,
          focusCategory: raw.focus_category || null,
          travelMode: raw.travel_mode || currentMap.travelMode || 'night',
          overpassResult: raw.overpass_result || null,
          comparison: raw.comparison || null,
        };

        setActiveMapState(normalized);
        activeMapStateRef.current = normalized;
        offRouteCountRef.current = 0;
        lastSpokenKeyRef.current = '';
        setDeviationWarning(false);

        const opStatus = normalized.overpassResult?.status;
        if (opStatus !== 'success') {
          setRecalculationNotice(
            'Route recalculated via OSRM, but OpenStreetMap safety facility data is currently unavailable — safety is unverified.'
          );
        } else {
          setRecalculationNotice('Recalculated safest available route.');
        }
        setNavState('navigating');
        if (onRouteRecalculated) {
          onRouteRecalculated(normalized);
        }
      } catch (err) {
        setNavState('navigating');
        setRecalculationNotice(
          err?.message ||
            'Routing API unavailable while recalculating. Follow your current direction or retry.'
        );
      } finally {
        recalcInFlightRef.current = false;
      }
    },
    [sessionId, onRouteRecalculated]
  );

  const handlePositionUpdate = useCallback(
    (position) => {
      const { latitude: lat, longitude: lng, accuracy, heading, speed } =
        position.coords;

      setNavError(null);
      const fix = {
        lat,
        lng,
        accuracy: Math.round(accuracy || 0),
        heading: typeof heading === 'number' ? heading : null,
        speed: typeof speed === 'number' ? speed : null,
        timestamp: position.timestamp || Date.now(),
      };
      setUserPosition(fix);

      // Accumulate genuine travelled distance (ignore GPS jitter < 4m)
      if (lastFixRef.current) {
        const stepDelta = haversineDistanceMeters(
          lastFixRef.current.lat,
          lastFixRef.current.lng,
          lat,
          lng
        );
        if (stepDelta >= 4 && stepDelta <= 1000) {
          setTravelledMeters((prev) => prev + stepDelta);
          lastFixRef.current = fix;
        }
      } else {
        lastFixRef.current = fix;
      }

      const currentMap = activeMapStateRef.current;
      const dest = currentMap?.destination;
      const route = getActiveRoute(currentMap);

      if (hasArrivedAtDestination(lat, lng, dest, ARRIVAL_RADIUS_METERS)) {
        clearWatcher();
        setEndedAt(Date.now());
        setNavState('arrived');
        setDeviationWarning(false);
        speakVoicePrompt('You have arrived at your destination.', {
          enabled: voiceEnabledRef.current,
          interrupt: true,
        });
        return;
      }

      if (!route) return;

      const nextProgress = computeRouteProgress(lat, lng, route);
      setProgress(nextProgress);

      if (nextProgress.nextStep) {
        maybeSpeakStep(
          nextProgress.nextStep,
          nextProgress.distanceToNextStepMeters
        );
      }

      // Route deviation check
      if (nextProgress.distanceToRouteMeters > 75 && (!accuracy || accuracy <= 100)) {
        offRouteCountRef.current += 1;
        setDeviationWarning(true);
      } else if (nextProgress.distanceToRouteMeters <= 55) {
        offRouteCountRef.current = 0;
        setDeviationWarning(false);
      }

      if (
        shouldTriggerDeviation({
          distanceToRouteMeters: nextProgress.distanceToRouteMeters,
          accuracyMeters: accuracy || 20,
          consecutiveOffRouteCount: offRouteCountRef.current,
          lastRecalcAt: lastRecalcAtRef.current,
        })
      ) {
        triggerRecalculation(lat, lng);
      }
    },
    [
      clearWatcher,
      getActiveRoute,
      maybeSpeakStep,
      triggerRecalculation,
    ]
  );

  const handleGeolocationError = useCallback(
    (err) => {
      let message =
        'Unable to read live GPS coordinates. Ensure location services are enabled.';
      if (err && typeof err.code === 'number') {
        if (err.code === 1) {
          message =
            'GPS permission denied. Allow browser location access to use live turn-by-turn navigation.';
          clearWatcher();
          setNavState('error');
        } else if (err.code === 2) {
          message =
            'GPS position unavailable. Move to an area with clearer signal or check device location settings.';
        } else if (err.code === 3) {
          message =
            'GPS signal timed out waiting for coordinates. Retrying live fix...';
        }
      }
      setNavError(message);
    },
    [clearWatcher]
  );

  const startNavigation = useCallback(
    (mapStateSnapshot) => {
      const targetMap = mapStateSnapshot || activeMapStateRef.current;
      const route = getActiveRoute(targetMap);
      const dest = targetMap?.destination;

      if (!dest || typeof dest.lat !== 'number' || typeof dest.lng !== 'number') {
        setNavError('Destination coordinates were not detected.');
        setNavState('error');
        return;
      }
      if (!route || !Array.isArray(route.coordinates) || route.coordinates.length < 2) {
        setNavError('No valid route geometry is available to navigate.');
        setNavState('error');
        return;
      }
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        setNavError('Browser Geolocation API is not supported on this device.');
        setNavState('error');
        return;
      }

      clearWatcher();
      stopVoiceGuidance();

      setActiveMapState(targetMap);
      activeMapStateRef.current = targetMap;
      setNavError(null);
      setDeviationWarning(false);
      setRecalculationNotice(null);
      setTravelledMeters(0);
      setStartedAt(Date.now());
      setEndedAt(null);
      lastFixRef.current = null;
      offRouteCountRef.current = 0;
      lastRecalcAtRef.current = 0;
      lastSpokenKeyRef.current = '';

      setProgress({
        distanceToRouteMeters: 0,
        closestCoordIndex: 0,
        remainingDistanceMeters: Math.round(route.distanceMeters || 0),
        remainingDurationSeconds: Math.round(route.durationSeconds || 0),
        currentStepIndex: 0,
        nextStep: route.steps?.[0] || null,
        upcomingSteps: (route.steps || []).slice(1, 5),
        distanceToNextStepMeters: Math.round(route.steps?.[0]?.distanceMeters || 0),
      });

      setNavState('requesting_gps');

      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          setNavState((prev) =>
            prev === 'requesting_gps' ? 'navigating' : prev
          );
          handlePositionUpdate(pos);
        },
        handleGeolocationError,
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 3000,
        }
      );
    },
    [clearWatcher, getActiveRoute, handleGeolocationError, handlePositionUpdate]
  );

  const endNavigation = useCallback(() => {
    clearWatcher();
    stopVoiceGuidance();
    setNavState('idle');
    setDeviationWarning(false);
    setRecalculationNotice(null);
    setNavError(null);
  }, [clearWatcher]);

  const toggleVoice = useCallback(() => {
    setVoiceEnabled((v) => !v);
  }, []);

  const activeRoute = getActiveRoute(effectiveMapState);

  return {
    navState,
    activeMapState: effectiveMapState,
    activeRoute,
    userPosition,
    progress,
    travelledMeters,
    startedAt,
    endedAt,
    deviationWarning,
    recalculationNotice,
    navError,
    isOnline,
    voiceEnabled,
    voiceSupported: isVoiceSupported(),
    toggleVoice,
    startNavigation,
    endNavigation,
  };
}
