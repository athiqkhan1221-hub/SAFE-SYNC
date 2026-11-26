import { ENV } from '../config/env.js';

function apiUrl(path) {
  return `${ENV.API_BASE_URL}${path}`;
}

function wrapNetworkError(err) {
  if (err?.name === 'AbortError') return err;
  if (err instanceof TypeError) {
    return new Error(
      'Unable to reach the SafeRoute AI backend (Failed to fetch). Make sure FastAPI is running on port 8000 (`npm run dev:backend`).'
    );
  }
  return err;
}

export async function checkAgentHealth(signal) {
  try {
    const res = await fetch(apiUrl('/api/health'), { signal });
    if (!res.ok) {
      throw new Error(`Backend health check failed (HTTP ${res.status})`);
    }
    return await res.json();
  } catch (err) {
    throw wrapNetworkError(err);
  }
}

async function sendStandardChat(payload, signal) {
  const jsonRes = await fetch(apiUrl('/api/agent/chat'), {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!jsonRes.ok) {
    throw new Error(`Agent backend returned HTTP ${jsonRes.status}`);
  }
  return await jsonRes.json();
}

/**
 * Send a conversational turn to the FastAPI Gemini agent via SSE streaming,
 * with automatic fallback to standard JSON `/api/agent/chat` if streaming fails.
 */
export async function sendAgentMessageStream({
  sessionId,
  message,
  clientGps = null,
  travelMode = null,
  onActivity,
  onToolCall,
  signal,
}) {
  const payload = {
    session_id: sessionId,
    message,
    client_gps: clientGps,
    travel_mode: travelMode,
  };

  let res;
  try {
    res = await fetch(apiUrl('/api/agent/chat/stream'), {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    throw wrapNetworkError(err);
  }

  if (!res.ok) {
    // Retry once via standard JSON endpoint on proxy/stream error
    if (res.status >= 500) {
      try {
        return await sendStandardChat(payload, signal);
      } catch (fallbackErr) {
        throw wrapNetworkError(fallbackErr);
      }
    }
    throw new Error(`Agent backend returned HTTP ${res.status}`);
  }

  if (!res.body) {
    try {
      return await sendStandardChat(payload, signal);
    } catch (err) {
      throw wrapNetworkError(err);
    }
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let finalResponse = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() || '';

    for (const rawEvent of events) {
      const dataLine = rawEvent
        .split('\n')
        .find((line) => line.startsWith('data: '));
      if (!dataLine) continue;

      const parsed = JSON.parse(dataLine.slice(6));
      if (parsed.type === 'activity' && onActivity) {
        onActivity(parsed.step);
      } else if (parsed.type === 'tool_call' && onToolCall) {
        onToolCall(parsed.trace);
      } else if (parsed.type === 'final') {
        finalResponse = parsed.response;
      }
    }
  }

  if (!finalResponse) {
    throw new Error('Agent stream closed before returning final response.');
  }

  return finalResponse;
}

export async function syncSelectedRouteToAgent(sessionId, routeId) {
  try {
    const res = await fetch(
      apiUrl(`/api/agent/session/${encodeURIComponent(sessionId)}/select-route`),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ route_id: routeId }),
      }
    );
    if (!res.ok) {
      throw new Error(`Failed to sync route selection (HTTP ${res.status})`);
    }
    return await res.json();
  } catch (err) {
    throw wrapNetworkError(err);
  }
}

export async function resetAgentSession(sessionId) {
  try {
    const res = await fetch(
      apiUrl(`/api/agent/session/${encodeURIComponent(sessionId)}/reset`),
      { method: 'POST' }
    );
    if (!res.ok) {
      throw new Error(`Failed to reset session (HTTP ${res.status})`);
    }
    return await res.json();
  } catch (err) {
    throw wrapNetworkError(err);
  }
}

export async function recalculateNavigationRoute({
  currentLat,
  currentLng,
  destination,
  travelMode = 'night',
  sessionId = '',
  signal,
}) {
  if (!destination || typeof destination.lat !== 'number' || typeof destination.lng !== 'number') {
    throw new Error('Destination coordinates are unavailable for recalculation.');
  }
  try {
    const res = await fetch(apiUrl('/api/navigation/recalculate'), {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        current_lat: currentLat,
        current_lng: currentLng,
        destination_lat: destination.lat,
        destination_lng: destination.lng,
        destination_label:
          destination.shortLabel || destination.label || 'Destination',
        travel_mode: travelMode,
        session_id: sessionId,
      }),
    });
    if (!res.ok) {
      let detail = `Routing service returned HTTP ${res.status}`;
      try {
        const errBody = await res.json();
        if (errBody?.detail) detail = errBody.detail;
      } catch {
        // ignore JSON parse errors
      }
      throw new Error(detail);
    }
    return await res.json();
  } catch (err) {
    throw wrapNetworkError(err);
  }
}
