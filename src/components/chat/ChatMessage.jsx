import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  ChevronDown,
  ChevronRight,
  Clock,
  Crosshair,
  ListOrdered,
  Loader2,
  MapPin,
  Navigation,
  Route,
  User,
  Wrench,
} from 'lucide-react';
import { SafetyMap } from '../map/SafetyMap.jsx';
import { RouteComparisonPanel } from '../planner/RouteComparisonPanel.jsx';
import { DirectionsDrawer } from '../navigation/DirectionsDrawer.jsx';

function renderFormattedText(text) {
  const lines = String(text || '').split('\n');
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={idx} className="h-2" />;
    }

    const parts = line.split(/(\*\*[^*]+\*\*)/g).map((part, pIdx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={pIdx} className="font-semibold text-[#f3f7ff]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={pIdx}>{part}</React.Fragment>;
    });

    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      return (
        <div key={idx} className="flex items-start gap-2 pl-1">
          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#7aa8f5]" />
          <span>{parts}</span>
        </div>
      );
    }

    return <p key={idx}>{parts}</p>;
  });
}

export function ChatMessage({
  message,
  onSelectRoute,
  onRetryAudit,
  onGrantBrowserGps,
  onStartNavigation,
  locatingGps,
}) {
  const [traceOpen, setTraceOpen] = useState(false);
  const [directionsOpen, setDirectionsOpen] = useState(false);
  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <div className="flex justify-end gap-3">
        <div className="max-w-[82%] rounded-2xl rounded-br-sm border border-[#1558c9]/45 bg-[#1558c9]/20 px-4 py-3 text-sm leading-relaxed text-[#f3f7ff]">
          {message.content}
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#1558c9]/40 bg-[#070b14] text-[#c8dcff]">
          <User className="h-4 w-4" />
        </div>
      </div>
    );
  }

  const toolCalls = message.toolCalls || [];
  const mapState = message.mapState;
  const showInlineMap = Boolean(
    mapState?.showMap && mapState?.routes && mapState.routes.length > 0
  );
  const selectedRoute = showInlineMap
    ? mapState.routes.find((r) => r.id === mapState.selectedRouteId) ||
      mapState.routes[0]
    : null;
  const isKeyMissing =
    message.status === 'missing_api_key' ||
    message.status === 'missing_gemini_api_key';
  const isLlmUnavailable =
    message.status === 'llm_unavailable' ||
    message.status === 'gemini_unavailable';
  const isError = message.status === 'error';

  return (
    <div className="flex items-start gap-3.5">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#1558c9]/50 bg-[#1558c9]/20 text-[#7aa8f5]">
        <Bot className="h-4 w-4" />
      </div>

      <div className="min-w-0 flex-1 space-y-3">
        {/* Optional Collapsible Tool Trace */}
        {toolCalls.length > 0 && (
          <div className="w-fit max-w-full rounded-xl border border-[#1558c9]/25 bg-[#070b14]/90">
            <button
              type="button"
              onClick={() => setTraceOpen((v) => !v)}
              className="flex items-center gap-2 px-3 py-1.5 text-left text-[11px] text-[#9eb5de] transition-colors hover:text-[#f3f7ff]"
            >
              <Wrench className="h-3 w-3 shrink-0 text-[#7aa8f5]" />
              <span className="truncate">
                Used {toolCalls.length}{' '}
                {toolCalls.length === 1 ? 'tool' : 'tools'}:{' '}
                {toolCalls.map((t) => t.tool_name).join(' → ')}
              </span>
              {traceOpen ? (
                <ChevronDown className="h-3 w-3 shrink-0 text-[#7aa8f5]" />
              ) : (
                <ChevronRight className="h-3 w-3 shrink-0 text-[#7aa8f5]" />
              )}
            </button>

            {traceOpen && (
              <div className="space-y-1.5 border-t border-[#1558c9]/20 px-3 py-2 text-[11px]">
                {toolCalls.map((tc) => (
                  <div
                    key={tc.step}
                    className="rounded-lg border border-[#1558c9]/20 bg-[#030407] p-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#7aa8f5]">
                        #{tc.step} {tc.tool_name}
                      </span>
                      <span className="rounded border border-[#1558c9]/35 px-1.5 py-0.5 text-[10px] text-[#c8dcff]">
                        {tc.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[#9eb5de]">{tc.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Inline Map + Route Comparison (ONLY shown when travel request triggered map display) */}
        {showInlineMap && (
          <div className="space-y-4">
            <SafetyMap
              compact
              startLocation={mapState.startLocation}
              destination={mapState.destination}
              routes={mapState.routes}
              corridorFacilities={mapState.corridorFacilities}
              selectedRouteId={mapState.selectedRouteId}
              focusCategory={mapState.focusCategory}
              onSelectRoute={(routeId) => onSelectRoute(message.id, routeId)}
              loadingStage="idle"
              overpassResult={mapState.overpassResult}
            />

            {/* Route Summary & Live Navigation Action Bar */}
            {selectedRoute && (
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#1558c9]/35 bg-[#070b14] p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#f3f7ff]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#7aa8f5]" />
                    <span className="truncate font-semibold">
                      {mapState.startLocation?.shortLabel ||
                        mapState.startLocation?.label ||
                        'Origin'}
                    </span>
                    <span className="text-[#7aa8f5]">→</span>
                    <span className="truncate font-semibold">
                      {mapState.destination?.shortLabel ||
                        mapState.destination?.label ||
                        'Destination'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#9eb5de]">
                    <span className="inline-flex items-center gap-1">
                      <Route className="h-3.5 w-3.5 text-[#7aa8f5]" />
                      {selectedRoute.shortName}: {selectedRoute.distanceLabel}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#7aa8f5]" />
                      {selectedRoute.durationLabel}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDirectionsOpen((v) => !v)}
                    aria-expanded={directionsOpen}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#1558c9]/45 bg-[#030407] px-3.5 py-2 text-xs font-semibold text-[#c8dcff] transition-colors hover:border-[#1558c9] hover:text-white"
                  >
                    <ListOrdered className="h-3.5 w-3.5 text-[#7aa8f5]" />
                    <span>
                      {directionsOpen ? 'Hide Directions' : 'Get Directions'}
                    </span>
                  </button>

                  {onStartNavigation && (
                    <button
                      type="button"
                      onClick={() => onStartNavigation(mapState)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1558c9] px-4 py-2 text-xs font-semibold text-[#f3f7ff] shadow-[0_0_20px_rgba(21,88,201,0.4)] transition-colors hover:bg-[#1e66e0]"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      <span>Start Navigation</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {mapState.comparison && (
              <RouteComparisonPanel
                compact
                comparison={mapState.comparison}
                selectedRouteId={mapState.selectedRouteId}
                onSelectRoute={(routeId) => onSelectRoute(message.id, routeId)}
                onRetryAudit={onRetryAudit}
                overpassResult={mapState.overpassResult}
                loadingStage="idle"
              />
            )}

            {directionsOpen && selectedRoute && (
              <DirectionsDrawer
                route={selectedRoute}
                startLocation={mapState.startLocation}
                destination={mapState.destination}
              />
            )}
          </div>
        )}

        {/* Natural-Language Agent Response */}
        <div
          className={`space-y-2 text-sm leading-relaxed ${
            isKeyMissing || isLlmUnavailable || isError
              ? 'rounded-2xl border border-[#1558c9]/55 bg-[#1558c9]/15 px-4 py-3 text-[#dce8ff]'
              : 'text-[#d8e5fb]'
          }`}
        >
          {(isKeyMissing || isLlmUnavailable || isError) && (
            <div className="flex items-center gap-2 text-xs font-semibold text-[#f3f7ff]">
              <AlertTriangle className="h-4 w-4 text-[#7aa8f5]" />
              <span>
                {isKeyMissing
                  ? 'Backend API Key Required'
                  : isLlmUnavailable
                    ? 'AI Service Temporarily Unavailable'
                    : 'Agent Error'}
              </span>
            </div>
          )}

          <div className="space-y-2">{renderFormattedText(message.content)}</div>

          {message.retryPrompt && onRetryAudit && (
            <button
              type="button"
              onClick={() => onRetryAudit(message.retryPrompt)}
              className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-[#1558c9] bg-[#030407] px-3 py-1.5 text-xs font-medium text-[#f3f7ff] transition-colors hover:bg-[#1558c9]/25"
            >
              <span>Try again</span>
            </button>
          )}

          {message.requiresGpsPermission && (
            <div className="mt-3 rounded-xl border border-[#1558c9]/45 bg-[#070b14] p-3">
              <p className="text-xs text-[#c8dcff]">
                {message.gpsPermissionReason ||
                  'SafeRoute AI needs your explicit browser permission to read your current GPS location.'}
              </p>
              <button
                type="button"
                onClick={onGrantBrowserGps}
                disabled={locatingGps}
                className="mt-2.5 inline-flex items-center gap-2 rounded-xl bg-[#1558c9] px-3.5 py-2 text-xs font-semibold text-[#f3f7ff] transition-colors hover:bg-[#1e66e0] disabled:opacity-60"
              >
                {locatingGps ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Crosshair className="h-3.5 w-3.5" />
                )}
                <span>
                  {locatingGps
                    ? 'Requesting GPS...'
                    : 'Allow Browser GPS & Continue'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
