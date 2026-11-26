import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  checkAgentHealth,
  resetAgentSession,
  sendAgentMessageStream,
  syncSelectedRouteToAgent,
} from '../services/agentApiService.js';
import { useGeolocation } from './useGeolocation.js';

const STORAGE_KEY = 'saferoute_chats_v1';

function createSessionId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `sr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeMapState(raw) {
  if (!raw || !raw.show_map || !Array.isArray(raw.routes) || raw.routes.length === 0) {
    return null;
  }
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
    showMap: true,
    action: raw.action || 'fit_routes',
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

function createEmptyConversation() {
  return {
    id: createSessionId(),
    title: 'New chat',
    updatedAt: Date.now(),
    messages: [],
    agentState: {},
  };
}

function loadInitialConversations() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return [createEmptyConversation()];
}

function deriveTitleFromMessage(text) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= 42) return clean;
  return `${clean.slice(0, 40)}...`;
}

export function useConversations() {
  const [conversations, setConversations] = useState(loadInitialConversations);
  const [activeId, setActiveId] = useState(() => {
    const loaded = loadInitialConversations();
    // Always open on a fresh empty chat if the most recent chat already has messages,
    // or select the existing empty chat so the initial screen shows NO map.
    const existingEmpty = loaded.find((c) => c.messages.length === 0);
    return existingEmpty ? existingEmpty.id : loaded[0].id;
  });

  const [isThinking, setIsThinking] = useState(false);
  const [liveActivity, setLiveActivity] = useState([]);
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

  // Persist conversation history cleanly
  useEffect(() => {
    try {
      // Strip heavy map coordinates when persisting many chats to avoid quota bloat,
      // keeping the last 12 conversations cleanly
      const toStore = conversations.slice(0, 12).map((c) => ({
        ...c,
        messages: c.messages.map((m) =>
          m.mapState
            ? {
                ...m,
                mapState: {
                  ...m.mapState,
                  corridorFacilities: (m.mapState.corridorFacilities || []).slice(0, 180),
                },
              }
            : m
        ),
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
    } catch {
      // ignore storage quota errors
    }
  }, [conversations]);

  const refreshHealth = useCallback((signal) => {
    checkAgentHealth(signal)
      .then((data) => {
        setBackendStatus({
          checked: true,
          reachable: true,
          llmConfigured: Boolean(data.llm_configured ?? data.gemini_configured),
          geminiConfigured: Boolean(data.gemini_configured),
          model: data.llm_model || data.gemini_model || '',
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
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refreshHealth(controller.signal);
    const interval = setInterval(() => {
      refreshHealth();
    }, 15000);

    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [refreshHealth]);

  const activeConversation = useMemo(() => {
    return (
      conversations.find((c) => c.id === activeId) ||
      conversations[0] ||
      createEmptyConversation()
    );
  }, [conversations, activeId]);

  const startNewChat = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    setIsThinking(false);
    setLiveActivity([]);
    clearGeoError();

    // Reuse an existing empty chat at top if one is already waiting
    const existingEmpty = conversations.find((c) => c.messages.length === 0);
    if (existingEmpty) {
      setActiveId(existingEmpty.id);
      return;
    }

    const fresh = createEmptyConversation();
    setConversations((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
  }, [conversations, clearGeoError]);

  const selectConversation = useCallback(
    (id) => {
      if (isThinking) return;
      clearGeoError();
      setActiveId(id);
    },
    [isThinking, clearGeoError]
  );

  const deleteConversation = useCallback(
    async (id) => {
      try {
        await resetAgentSession(id);
      } catch {
        // ignore if offline
      }
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== id);
        if (remaining.length === 0) {
          const fresh = createEmptyConversation();
          setActiveId(fresh.id);
          return [fresh];
        }
        if (activeId === id) {
          setActiveId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeId]
  );

  const inFlightRef = useRef(false);

  const sendMessage = useCallback(
    async (text, { clientGps = null, travelMode = null } = {}) => {
      const trimmed = (text || '').trim();
      if (!trimmed || isThinking || inFlightRef.current) return;
      inFlightRef.current = true;

      const targetId = activeConversation.id;
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      const userMsg = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: trimmed,
        timestamp: Date.now(),
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetId
            ? {
                ...c,
                title:
                  c.messages.length === 0
                    ? deriveTitleFromMessage(trimmed)
                    : c.title,
                updatedAt: Date.now(),
                messages: [...c.messages, userMsg],
              }
            : c
        )
      );

      setIsThinking(true);
      setLiveActivity([]);

      try {
        const res = await sendAgentMessageStream({
          sessionId: targetId,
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
        });

        setBackendStatus((prev) => ({
          ...prev,
          checked: true,
          reachable: true,
        }));

        const msgMapState = normalizeMapState(res.map_state);

        const assistantMsg = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          status: res.status,
          errorCode: res.error_code || null,
          requiresGpsPermission: Boolean(res.requires_gps_permission),
          gpsPermissionReason: res.gps_permission_reason || null,
          toolCalls: res.tool_calls || [],
          mapState: msgMapState,
          retryPrompt:
            res.status === 'llm_unavailable' ||
            res.status === 'gemini_unavailable' ||
            res.status === 'error'
              ? trimmed
              : null,
          timestamp: Date.now(),
        };

        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetId
              ? {
                  ...c,
                  updatedAt: Date.now(),
                  agentState: res.agent_state || {},
                  messages: [...c.messages, assistantMsg],
                }
              : c
          )
        );
      } catch (err) {
        if (err?.name === 'AbortError') return;
        refreshHealth();
        const msg =
          err?.message ||
          'Unable to reach the SafeRoute AI FastAPI backend. Ensure uvicorn is running on port 8000.';
        const errMsg = {
          id: `a-err-${Date.now()}`,
          role: 'assistant',
          content: msg,
          status: 'error',
          toolCalls: [],
          mapState: null,
          timestamp: Date.now(),
        };
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetId
              ? {
                  ...c,
                  updatedAt: Date.now(),
                  messages: [...c.messages, errMsg],
                }
              : c
          )
        );
      } finally {
        inFlightRef.current = false;
        setIsThinking(false);
        setLiveActivity([]);
      }
    },
    [activeConversation.id, isThinking, refreshHealth]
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
      // geoError banner handles permission denial gracefully
    }
  }, [clearGeoError, getCurrentPosition, sendMessage]);

  const selectRouteInMessage = useCallback(
    async (messageId, routeId) => {
      const targetChatId = activeConversation.id;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetChatId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === messageId && m.mapState
                    ? {
                        ...m,
                        mapState: { ...m.mapState, selectedRouteId: routeId },
                      }
                    : m
                ),
              }
            : c
        )
      );

      try {
        await syncSelectedRouteToAgent(targetChatId, routeId);
      } catch {
        // non-blocking
      }
    },
    [activeConversation.id]
  );

  return {
    conversations,
    activeConversation,
    isThinking,
    liveActivity,
    backendStatus,
    locatingGps,
    geoError,
    clearGeoError,
    startNewChat,
    selectConversation,
    deleteConversation,
    sendMessage,
    grantBrowserGpsAndContinue,
    selectRouteInMessage,
  };
}
