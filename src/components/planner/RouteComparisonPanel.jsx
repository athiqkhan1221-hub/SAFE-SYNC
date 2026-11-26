import React from 'react';
import {
  AlertTriangle,
  Building2,
  Bus,
  CheckCircle2,
  Clock,
  Database,
  Info,
  Lightbulb,
  Loader2,
  Map as MapIcon,
  RefreshCw,
  Shield,
  Sparkles,
} from 'lucide-react';
import { Tooltip } from '../common/Tooltip.jsx';

function getStatusBadge(loadingStage, overpassResult, overpassStatus) {
  if (loadingStage === 'routing' || loadingStage === 'auditing') {
    return {
      label:
        loadingStage === 'routing'
          ? 'Loading: Fetching OSRM Routes'
          : 'Loading: Auditing Overpass Facilities',
      icon: Loader2,
      spin: true,
    };
  }
  if (overpassResult?.fromCache) {
    return {
      label: 'Cached Data (OSM Corridor)',
      icon: Database,
      spin: false,
    };
  }
  if (overpassStatus === 'success') {
    return {
      label: 'Success: Live OSM Evidence',
      icon: CheckCircle2,
      spin: false,
    };
  }
  if (overpassStatus === 'no_mapped_results') {
    return {
      label: 'No Mapped Results (Unknown)',
      icon: Info,
      spin: false,
    };
  }
  if (overpassStatus === 'timeout') {
    return {
      label: 'Timeout: Overpass Timed Out',
      icon: Clock,
      spin: false,
    };
  }
  return {
    label: 'API Unavailable: Overpass Failed',
    icon: AlertTriangle,
    spin: false,
  };
}

export function RouteComparisonPanel({
  comparison,
  selectedRouteId,
  onSelectRoute,
  onRetryAudit,
  overpassResult,
  loadingStage,
  compact = false,
}) {
  const {
    routes = [],
    hasSufficientData,
    overpassStatus,
    overpassFailed,
    corridorRadiusMeters = 300,
    recommendationRationale,
    insufficiencyReason,
  } = comparison || {};

  if (!routes.length) return null;

  const badge = getStatusBadge(loadingStage, overpassResult, overpassStatus);
  const BadgeIcon = badge.icon;

  return (
    <section className="space-y-4 rounded-2xl border border-[#1558c9]/30 bg-[#070b14] p-4 sm:p-5">
      <div className="flex flex-col justify-between gap-2.5 border-b border-[#1558c9]/20 pb-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-headline text-sm font-bold tracking-wide text-[#f3f7ff] sm:text-base">
              Route Evidence Comparison
            </h3>
            <Tooltip
              label="About OpenStreetMap mapped evidence"
              content={`Counts reflect deduplicated OpenStreetMap facilities within ${corridorRadiusMeters} m of each route geometry. Missing map data is labelled Unknown, not Unsafe, and never guarantees personal safety.`}
            />
          </div>
          <p className="mt-0.5 text-xs text-[#9eb5de]">
            Mapped OpenStreetMap evidence within {corridorRadiusMeters} m of
            each route — click a route to highlight it on the map.
          </p>
        </div>

        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#1558c9]/45 bg-[#030407] px-3 py-1 text-[11px] font-medium text-[#c8dcff]">
          <BadgeIcon
            className={`h-3.5 w-3.5 text-[#7aa8f5] ${
              badge.spin ? 'animate-spin' : ''
            }`}
          />
          <span>{badge.label}</span>
        </span>
      </div>

      {recommendationRationale && (
        <div className="rounded-xl border border-[#1558c9]/25 bg-[#030407]/85 px-3.5 py-2.5 text-xs leading-relaxed text-[#c8dcff]">
          {recommendationRationale}
        </div>
      )}

      {!hasSufficientData && loadingStage === 'idle' && (
        <div className="rounded-xl border border-[#1558c9]/55 bg-[#1558c9]/15 p-3.5 text-sm text-[#dce8ff]">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#7aa8f5]" />
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#f3f7ff]">
                  {insufficiencyReason ||
                    'Insufficient geographic information to make a reliable safety comparison.'}
                </p>
                <p className="text-[11px] text-[#c8dcff]">
                  {overpassFailed
                    ? 'Overpass did not complete cleanly. Missing evidence is marked Unknown (not Unsafe).'
                    : 'An empty Overpass response means features are unmapped (Unknown) in OpenStreetMap, not proof that a road is unsafe.'}
                </p>
              </div>
            </div>

            {overpassFailed && onRetryAudit && (
              <button
                type="button"
                onClick={onRetryAudit}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#1558c9] bg-[#030407] px-3 py-1.5 text-xs font-medium text-[#f3f7ff] transition-colors hover:bg-[#1558c9]/25"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#7aa8f5]" />
                <span>Retry Overpass</span>
              </button>
            )}
          </div>
        </div>
      )}

      <div
        className={`grid gap-3.5 ${
          compact || routes.length <= 2
            ? 'md:grid-cols-2'
            : 'lg:grid-cols-2 xl:grid-cols-3'
        }`}
      >
        {routes.map((route) => {
          const isSelected = route.id === selectedRouteId;
          const m = route.metrics;

          return (
            <article
              key={route.id}
              onClick={() => onSelectRoute(route.id)}
              className={`cursor-pointer rounded-2xl border p-4 transition-all duration-200 ${
                isSelected
                  ? 'border-[#1558c9] bg-[#1558c9]/14 shadow-[0_0_24px_rgba(21,88,201,0.22)]'
                  : 'border-[#1558c9]/25 bg-[#030407]/85 hover:border-[#1558c9]/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {hasSufficientData && route.isRecommended && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#1558c9] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                        <Sparkles className="h-2.5 w-2.5" />
                        Recommended
                      </span>
                    )}
                    {route.isShortest && (
                      <span className="rounded-full border border-[#1558c9]/40 px-2 py-0.5 text-[10px] text-[#9eb5de]">
                        Shortest Path
                      </span>
                    )}
                    {isSelected && (
                      <span className="rounded-full border border-[#7aa8f5]/50 bg-[#1558c9]/20 px-2 py-0.5 text-[10px] text-[#c8dcff]">
                        Shown on Map
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-semibold text-[#f3f7ff]">
                    {route.name}
                  </h4>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-[#1558c9]/20 bg-[#070b14] p-2.5">
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-[#667fab]">
                    Distance
                  </span>
                  <span className="text-sm font-semibold text-[#f3f7ff]">
                    {route.distanceLabel}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-[#667fab]">
                    Est. Duration
                  </span>
                  <span className="text-sm font-semibold text-[#f3f7ff]">
                    {route.durationLabel}
                  </span>
                </div>
              </div>

              <dl className="mt-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between border-b border-[#1558c9]/15 pb-1.5">
                  <dt className="flex items-center gap-1.5 text-[#9eb5de]">
                    <Building2 className="h-3.5 w-3.5 text-[#7aa8f5]" />
                    <span>Hospitals &amp; Clinics ({corridorRadiusMeters} m)</span>
                  </dt>
                  <dd className="font-semibold text-[#f3f7ff]">
                    {m.medicalCount !== null
                      ? `${m.medicalCount} (${m.hospitalCount}H / ${m.clinicCount}C)`
                      : 'Unknown'}
                  </dd>
                </div>

                <div className="flex items-center justify-between border-b border-[#1558c9]/15 pb-1.5">
                  <dt className="flex items-center gap-1.5 text-[#9eb5de]">
                    <Shield className="h-3.5 w-3.5 text-[#7aa8f5]" />
                    <span>Police Stations ({corridorRadiusMeters} m)</span>
                  </dt>
                  <dd className="font-semibold text-[#f3f7ff]">
                    {m.policeCount !== null ? m.policeCount : 'Unknown'}
                  </dd>
                </div>

                <div className="flex items-center justify-between border-b border-[#1558c9]/15 pb-1.5">
                  <dt className="flex items-center gap-1.5 text-[#9eb5de]">
                    <Lightbulb className="h-3.5 w-3.5 text-[#7aa8f5]" />
                    <span>Mapped Streetlights</span>
                  </dt>
                  <dd className="font-semibold text-[#f3f7ff]">
                    {m.streetlightCount !== null
                      ? m.streetlightCount
                      : 'Unknown'}
                  </dd>
                </div>

                <div className="flex items-center justify-between border-b border-[#1558c9]/15 pb-1.5">
                  <dt className="flex items-center gap-1.5 text-[#9eb5de]">
                    <Bus className="h-3.5 w-3.5 text-[#7aa8f5]" />
                    <span>Bus Stops &amp; Shelters</span>
                  </dt>
                  <dd className="font-semibold text-[#f3f7ff]">
                    {m.publicAmenitiesCount !== null
                      ? `${m.publicAmenitiesCount} (${m.busStopCount}B / ${m.shelterCount}S)`
                      : 'Unknown'}
                  </dd>
                </div>

                <div className="flex items-center justify-between">
                  <dt className="flex items-center gap-1.5 text-[#9eb5de]">
                    <MapIcon className="h-3.5 w-3.5 text-[#7aa8f5]" />
                    <span>Road Name Coverage</span>
                  </dt>
                  <dd className="font-semibold text-[#f3f7ff]">
                    {m.dataCoverage} ({m.namedRoadPercent}%)
                  </dd>
                </div>
              </dl>

              <div className="mt-3 rounded-xl border border-[#1558c9]/20 bg-[#070b14] p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7aa8f5]">
                  Missing or Unavailable Evidence
                </p>
                <ul className="mt-1 space-y-1 text-[11px] leading-snug text-[#9eb5de]/90">
                  {route.limitations.slice(0, 3).map((lim, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#7aa8f5]" />
                      <span>{lim}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
