import { useCallback, useEffect, useRef, useState } from 'react';
import {
  checkAgentHealth,
  resetAgentSession,
  sendAgentMessageStream,
  syncSelectedRouteToAgent,
} from '../services/agentApiService.js';
import { useGeolocation } from './useGeolocation.js';

function createSessionId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `sr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const INITIAL_MAP_STATE = {
  action: 'idle',
  startLocation: null,
  destination: null,
  routes: [],
  corridorFacilities: [],
  selectedRouteId: null,
  focusCategory: null,
  travelMode: 'night',
  overpassResult: null,
  comparison: null,
};

function normalizeMapState(raw) {
  if (!raw) return INITIAL_MAP_STATE;
  const start = raw.start_location
    ? {
        ...raw.start_location,
        shortLabel:
          raw.start_location.short_label || raw.start_location.label || 'Start',
      }
    : null;
  const dest = raw.destination
    ? {
        ...raw.destination,
        shortLabel:
          raw.destination.short_label || raw.destination.label || 'Destination',
      }
    : null;

  return {
    action: raw.action || 'idle',
    startLocation: start,
    destination: dest,
    routes: raw.routes || [],
    corridorFacilities: raw.corridor_facilities || [],
    selectedRouteId: raw.selected_route_id || null,
    focusCategory: raw.focus_category || null,
    travelMode: raw.travel_mode || 'night',
    overpassResult: raw.overpass_result || null,
    comparison: raw.comparison || null,
  };
}

export function useAgentChat() {
  const [sessionId, setSessionId] = useState(createSessionId);
  const [messages, setMessages] = useState([]);
  const [isThinking, setIsThinking] = useState(false);
  const [liveActivity, setLiveActivity] = useState([]);
  const [liveToolCalls, setLiveToolCalls] = useState([]);
  const [mapState, setMapState] = useState(INITIAL_MAP_STATE);
  const [agentState, setAgentState] = useState({});
  const [backendStatus, setBackendStatus] = useState({
    checked: false,
    reachable: false,
    geminiConfigured: false,
    model: '',
    error: null,
  });

  const abortRef = useRef(null);
  const { locating: locatingGps, geoError, getCurrentPosition, clearGeoError } =
    useGeolocation();

  useEffect(() => {
    const controller = new AbortController();
    checkAgentHealth(controller.signal)
      .then((data) => {
        setBackendStatus({
          checked: true,
          reachable: true,
          geminiConfigured: Boolean(data.gemini_configured),
          model: data.gemini_model || '',
          error: null,
        });
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setBackendStatus({
          checked: true,
          reachable: false,
          geminiConfigured: false,
          model: '',
          error: err?.message || 'Backend unreachable',
        });
      });

    return () => controller.abort();
  }, []);

  const sendMessage = useCallback(
    async (text, { clientGps = null, travelMode = null, silentUserBubble = false } = {}) => {
      const trimmed = (text || '').trim();
      if (!trimmed || isThinking) return;

      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      if (!silentUserBubble) {
        setMessages((prev) => [
          ...prev,
          {
            id: `u-${Date.now()}`,
            role: 'user',
            content: trimmed,
            timestamp: Date.now(),
          },
        ]);
      }

      setIsThinking(true);
      setLiveActivity([]);
      setLiveToolCalls([]);

      try {
        const res = await sendAgentMessageStream({
          sessionId,
          message: trimmed,
          clientGps,
          travelMode,
          signal: controller.signal,
          onActivity: (step) => {
            setLiveActivity((prev) => {
              const filtered = prev.filter(
                (s) => !(s.stage === step.stage && s.status === 'in_progress')
              );
              return [...filtered, step];
            });
          },
          onToolCall: (trace) => {
            setLiveToolCalls((prev) => [...prev, trace]);
          },
        });

        setMapState(normalizeMapState(res.map_state));
        setAgentState(res.agent_state || {});

        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: res.reply,
            status: res.status,
            requiresGpsPermission: Boolean(res.requires_gps_permission),
            gpsPermissionReason: res.gps_permission_reason || null,
            activityLog: res.activity_log || [],
            toolCalls: res.tool_calls || [],
            timestamp: Date.now(),
          },
        ]);
      } catch (err) {
        if (err?.name === 'AbortError') return;
        const msg =
          err?.message ||
          'Unable to reach the SafeRoute AI FastAPI backend. Ensure uvicorn is running on port 8000.';
        setMessages((prev) => [
          ...prev,
          {
            id: `a-err-${Date.now()}`,
            role: 'assistant',
            content: msg,
            status: 'error',
            activityLog: [],
            toolCalls: [],
            timestamp: Date.now(),
          },
        ]);
      } finally {
        setIsThinking(false);
        setLiveActivity([]);
        setLiveToolCalls([]);
      }
    },
    [sessionId, isThinking]
  );

  const grantBrowserGpsAndContinue = useCallback(async () => {
    clearGeoError();
    try {
      const gpsPlace = await getCurrentPosition();
      await sendMessage(
        `I granted browser GPS permission. My current location is ${gpsPlace.shortLabel} (${gpsPlace.lat.toFixed(
          5
        )}, ${gpsPlace.lng.toFixed(5)}). Please continue.`,
        {
          clientGps: {
            lat: gpsPlace.lat,
            lng: gpsPlace.lng,
            accuracy_meters: gpsPlace.accuracy,
            label: gpsPlace.label,
            short_label: gpsPlace.shortLabel,
          },
        }
      );
    } catch {
      // Error surfaced via geoError banner
    }
  }, [clearGeoError, getCurrentPosition, sendMessage]);

  const selectRoute = useCallback(
    async (routeId) => {
      setMapState((prev) => ({ ...prev, selectedRouteId: routeId }));
      try {
        const res = await syncSelectedRouteToAgent(sessionId, routeId);
        setMapState(normalizeMapState(res.map_state));
        setAgentState(res.agent_state || {});
      } catch (err) {
        console.warn('[SafeRoute Agent] Route sync warning:', err);
      }
    },
    [sessionId]
  );

  const startNewJourney = useCallback(async () => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    try {
      await resetAgentSession(sessionId);
    } catch {
      // ignore if backend not reachable
    }
    const nextId = createSessionId();
    setSessionId(nextId);
    setMessages([]);
    setMapState(INITIAL_MAP_STATE);
    setAgentState({});
    setLiveActivity([]);
    setLiveToolCalls([]);
    clearGeoError();
  }, [sessionId, clearGeoError]);

  return {
    sessionId,
    messages,
    isThinking,
    liveActivity,
    liveToolCalls,
    mapState,
    agentState,
    backendStatus,
    locatingGps,
    geoError,
    clearGeoError,
    sendMessage,
    grantBrowserGpsAndContinue,
    selectRoute,
    startNewJourney,
  };
}
