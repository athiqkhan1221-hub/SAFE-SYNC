import React from 'react';
import {
  AlertTriangle,
  Building2,
  Clock,
  Lightbulb,
  RefreshCw,
  Route,
  Shield,
  Sparkles,
  Stethoscope,
} from 'lucide-react';

export function RouteAlternativesList({
  comparison,
  selectedRouteId,
  onSelectRoute,
  onRetryAudit,
  loadingStage,
}) {
  const {
    routes = [],
    hasSufficientData,
    overpassStatus,
    overpassFailed,
  } = comparison || {};

  if (loadingStage === 'routing') {
    return (
      <div className="space-y-3 rounded-2xl border border-[#1558c9]/30 bg-[#070b14] p-5">
        <div className="h-4 w-40 animate-pulse rounded bg-[#1558c9]/25" />
        <div className="h-20 animate-pulse rounded-xl bg-[#1558c9]/10" />
        <div className="h-20 animate-pulse rounded-xl bg-[#1558c9]/10" />
      </div>
    );
  }

  if (!routes.length) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-headline text-sm font-bold tracking-wide text-[#f3f7ff]">
          Route Alternatives ({routes.length})
        </h3>
        {loadingStage === 'auditing' ? (
          <span className="text-[11px] font-medium text-[#7aa8f5]">
            Loading: Querying Overpass...
          </span>
        ) : routes.length === 1 ? (
          <span className="text-[11px] text-[#9eb5de]">
            1 route (no alternatives from OSRM)
          </span>
        ) : null}
      </div>

      {routes.length === 1 && loadingStage === 'idle' && (
        <p className="rounded-xl border border-[#1558c9]/25 bg-[#070b14] px-3 py-2 text-[11px] text-[#9eb5de]">
          OSRM returned 1 valid route; no alternative corridors were available.
        </p>
      )}

      {overpassFailed && loadingStage === 'idle' && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#1558c9]/50 bg-[#1558c9]/15 px-3 py-2 text-xs text-[#dce8ff]">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#7aa8f5]" />
            <span>
              {overpassStatus === 'timeout'
                ? 'Overpass Timeout (Evidence Unknown)'
                : 'Overpass API Unavailable (Evidence Unknown)'}
            </span>
          </span>
          {onRetryAudit && (
            <button
              type="button"
              onClick={onRetryAudit}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#1558c9]/60 bg-[#030407] px-2.5 py-1 text-[11px] font-medium text-[#f3f7ff] hover:border-[#7aa8f5]"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      <div className="space-y-2.5">
        {routes.map((route) => {
          const isSelected = route.id === selectedRouteId;
          const m = route.metrics;

          return (
            <button
              key={route.id}
              type="button"
              onClick={() => onSelectRoute(route.id)}
              className={`w-full rounded-2xl border p-4 text-left transition-all duration-200 ${
                isSelected
                  ? 'border-[#1558c9] bg-[#1558c9]/15 shadow-[0_0_24px_rgba(21,88,201,0.22)]'
                  : 'border-[#1558c9]/25 bg-[#070b14] hover:border-[#1558c9]/60'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#f3f7ff]">
                      {route.name}
                    </span>
                    {hasSufficientData && route.isRecommended && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#1558c9] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#f3f7ff]">
                        <Sparkles className="h-2.5 w-2.5" />
                        Recommended
                      </span>
                    )}
                    {route.isShortest && (
                      <span className="rounded-full border border-[#1558c9]/40 bg-[#030407] px-2 py-0.5 text-[10px] font-medium text-[#9eb5de]">
                        Shortest
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#c8dcff]">
                    <span className="inline-flex items-center gap-1">
                      <Route className="h-3.5 w-3.5 text-[#7aa8f5]" />
                      {route.distanceLabel}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#7aa8f5]" />
                      {route.durationLabel}
                    </span>
                  </div>
                </div>

                {route.experimentalSupportScore !== null && (
                  <div className="rounded-xl border border-[#1558c9]/40 bg-[#030407] px-2.5 py-1.5 text-right">
                    <div className="text-[10px] uppercase tracking-wider text-[#7aa8f5]">
                      Exp. Support
                    </div>
                    <div className="text-sm font-bold text-[#f3f7ff]">
                      {route.experimentalSupportScore}/100
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#1558c9]/15 pt-2.5 text-[11px] text-[#9eb5de]">
                {overpassFailed ? (
                  <span className="text-[#667fab]">
                    Facility evidence: Unknown (Overpass failed)
                  </span>
                ) : loadingStage === 'auditing' ? (
                  <span className="text-[#7aa8f5]">
                    Matching facilities within 300 m...
                  </span>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#030407]/80 px-2 py-0.5">
                      <Shield className="h-3 w-3 text-[#7aa8f5]" />
                      Police: {m.policeCount ?? 'Unknown'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#030407]/80 px-2 py-0.5">
                      <Building2 className="h-3 w-3 text-[#7aa8f5]" />
                      Hosp: {m.hospitalCount ?? 'Unknown'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#030407]/80 px-2 py-0.5">
                      <Stethoscope className="h-3 w-3 text-[#7aa8f5]" />
                      Clinics: {m.clinicCount ?? 'Unknown'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#030407]/80 px-2 py-0.5">
                      <Lightbulb className="h-3 w-3 text-[#7aa8f5]" />
                      Lights:{' '}
                      {m.streetlightCount !== null
                        ? m.streetlightCount
                        : 'Unknown'}
                    </span>
                  </>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
