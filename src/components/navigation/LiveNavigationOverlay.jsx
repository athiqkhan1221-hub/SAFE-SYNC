import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Crosshair,
  Loader2,
  Navigation,
  RefreshCw,
  Route,
  Siren,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { formatDistance, formatDuration } from '../../utils/geoUtils.js';
import { ManeuverIcon } from './ManeuverIcon.jsx';
import { SafetyMap } from '../map/SafetyMap.jsx';

export function LiveNavigationOverlay({
  navState,
  activeMapState,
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
  voiceSupported,
  onToggleVoice,
  onEndNavigation,
  onOpenSOS,
}) {
  if (navState === 'idle') return null;

  const destination = activeMapState?.destination;
  const destLabel =
    destination?.shortLabel || destination?.label || 'Destination';

  // Destination Arrived Completion Screen
  if (navState === 'arrived') {
    const actualSeconds =
      startedAt && endedAt
        ? Math.max(1, Math.round((endedAt - startedAt) / 1000))
        : null;
    const displayTravelled =
      travelledMeters >= 30
        ? formatDistance(travelledMeters)
        : activeRoute?.distanceLabel || 'Arrived';

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Destination Arrived"
        className="fixed inset-0 z-[1050] flex items-center justify-center bg-[#030407]/95 p-4 backdrop-blur-xl"
      >
        <div className="w-full max-w-lg rounded-2xl border border-[#1558c9] bg-[#070b14] p-6 text-center shadow-[0_24px_80px_rgba(21,88,201,0.35)] sm:p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#1558c9] bg-[#1558c9]/20 text-[#7aa8f5]">
            <CheckCircle2 className="h-8 w-8" />
          </div>

          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#7aa8f5]">
            Navigation Completed
          </span>
          <h2 className="font-headline mt-2 text-2xl font-bold text-[#f3f7ff] sm:text-3xl">
            You Have Arrived
          </h2>
          <p className="mt-2 text-sm text-[#c8dcff]">{destLabel}</p>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#1558c9]/25 bg-[#030407] p-3">
              <span className="block text-[10px] uppercase tracking-wider text-[#667fab]">
                Distance Travelled
              </span>
              <span className="mt-1 block text-base font-bold text-[#f3f7ff]">
                {displayTravelled}
              </span>
            </div>

            <div className="rounded-xl border border-[#1558c9]/25 bg-[#030407] p-3">
              <span className="block text-[10px] uppercase tracking-wider text-[#667fab]">
                Estimated Duration
              </span>
              <span className="mt-1 block text-base font-bold text-[#f3f7ff]">
                {activeRoute?.durationLabel || 'N/A'}
              </span>
            </div>

            <div className="rounded-xl border border-[#1558c9]/25 bg-[#030407] p-3">
              <span className="block text-[10px] uppercase tracking-wider text-[#667fab]">
                Actual Duration
              </span>
              <span className="mt-1 block text-base font-bold text-[#f3f7ff]">
                {actualSeconds ? formatDuration(actualSeconds) : 'Unavailable'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onEndNavigation}
            className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1558c9] px-5 py-3 text-sm font-semibold text-[#f3f7ff] shadow-[0_0_24px_rgba(21,88,201,0.45)] transition-colors hover:bg-[#1e66e0]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Dashboard</span>
          </button>
        </div>
      </div>
    );
  }

  const nextStep = progress?.nextStep;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live Route Navigation"
      className="fixed inset-0 z-[1000] flex flex-col bg-[#030407] text-[#f3f7ff]"
    >
      {/* Top Navigation HUD Header */}
      <div className="border-b border-[#1558c9]/30 bg-[#070b14] px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#1558c9] bg-[#1558c9] text-[#f3f7ff] shadow-[0_0_20px_rgba(21,88,201,0.45)]">
              {navState === 'recalculating' ? (
                <RefreshCw className="h-5 w-5 animate-spin" />
              ) : (
                <ManeuverIcon
                  maneuverType={nextStep?.maneuverType}
                  modifier={nextStep?.modifier}
                  className="h-5 w-5"
                />
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#7aa8f5]">
                  {navState === 'requesting_gps'
                    ? 'Acquiring Live GPS...'
                    : navState === 'recalculating'
                      ? 'Recalculating Route...'
                      : progress?.distanceToNextStepMeters
                        ? `In ${formatDistance(progress.distanceToNextStepMeters)}`
                        : 'Next Instruction'}
                </span>
                {activeRoute?.shortName && (
                  <span className="rounded-full border border-[#1558c9]/40 bg-[#030407] px-2 py-0.5 text-[10px] text-[#c8dcff]">
                    {activeRoute.shortName}
                  </span>
                )}
              </div>

              <h2 className="font-headline text-base font-bold text-[#f3f7ff] sm:text-xl">
                {nextStep?.instruction || 'Follow highlighted route'}
              </h2>
              {nextStep?.roadName && (
                <p className="text-xs text-[#9eb5de]">{nextStep.roadName}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {voiceSupported && (
              <button
                type="button"
                onClick={onToggleVoice}
                aria-pressed={voiceEnabled}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                  voiceEnabled
                    ? 'border-[#1558c9] bg-[#1558c9]/20 text-[#f3f7ff]'
                    : 'border-[#1558c9]/35 bg-[#030407] text-[#9eb5de]'
                }`}
              >
                {voiceEnabled ? (
                  <Volume2 className="h-4 w-4 text-[#7aa8f5]" />
                ) : (
                  <VolumeX className="h-4 w-4 text-[#667fab]" />
                )}
                <span className="hidden sm:inline">
                  {voiceEnabled ? 'Voice On' : 'Voice Off'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenSOS}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1558c9] bg-[#1558c9] px-3 py-2 text-xs font-semibold text-[#f3f7ff] shadow-[0_0_16px_rgba(21,88,201,0.4)] hover:bg-[#1e66e0]"
            >
              <Siren className="h-4 w-4" />
              <span>SOS</span>
            </button>

            <button
              type="button"
              onClick={onEndNavigation}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1558c9]/45 bg-[#030407] px-3 py-2 text-xs font-medium text-[#c8dcff] hover:border-[#1558c9] hover:text-white"
            >
              <X className="h-4 w-4" />
              <span>End</span>
            </button>
          </div>
        </div>
      </div>

      {/* Warning / Error / Deviation Strip */}
      {(navError || deviationWarning || recalculationNotice || !isOnline) && (
        <div className="space-y-1.5 border-b border-[#1558c9]/25 bg-[#1558c9]/15 px-4 py-2 text-xs text-[#dce8ff] sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#f3f7ff]">
                <WifiOff className="h-3.5 w-3.5 text-[#7aa8f5]" />
                Internet connection lost — map tiles and recalculation may be unavailable.
              </span>
            )}
            {deviationWarning && (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#f3f7ff]">
                <AlertTriangle className="h-3.5 w-3.5 text-[#7aa8f5]" />
                Route deviation detected (~{progress?.distanceToRouteMeters} m off route).
              </span>
            )}
            {recalculationNotice && (
              <span className="inline-flex items-center gap-1.5 text-[#c8dcff]">
                <RefreshCw className="h-3.5 w-3.5 text-[#7aa8f5]" />
                {recalculationNotice}
              </span>
            )}
            {navError && (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#f3f7ff]">
                <AlertTriangle className="h-3.5 w-3.5 text-[#7aa8f5]" />
                {navError}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Main Live Map + Upcoming Turns Split */}
      <div className="mx-auto grid min-h-0 w-full max-w-6xl flex-1 gap-4 p-4 lg:grid-cols-12">
        <div className="min-h-[320px] lg:col-span-8">
          <SafetyMap
            startLocation={activeMapState?.startLocation}
            destination={activeMapState?.destination}
            routes={activeMapState?.routes || []}
            corridorFacilities={activeMapState?.corridorFacilities || []}
            selectedRouteId={activeRoute?.id}
            focusCategory={activeMapState?.focusCategory}
            userPosition={userPosition}
            followUser
            onSelectRoute={() => {}}
            loadingStage={navState === 'recalculating' ? 'auditing' : 'idle'}
            overpassResult={activeMapState?.overpassResult}
          />
        </div>

        {/* Side Telemetry & Upcoming Turns */}
        <aside className="flex flex-col gap-3 overflow-y-auto lg:col-span-4">
          {/* Remaining Distance & ETA */}
          <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-[#1558c9]/35 bg-[#070b14] p-4">
            <div>
              <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#667fab]">
                <Route className="h-3 w-3 text-[#7aa8f5]" />
                Remaining
              </span>
              <span className="mt-1 block text-lg font-bold text-[#f3f7ff]">
                {progress
                  ? formatDistance(progress.remainingDistanceMeters)
                  : activeRoute?.distanceLabel || 'N/A'}
              </span>
            </div>
            <div>
              <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#667fab]">
                <Clock className="h-3 w-3 text-[#7aa8f5]" />
                Est. Time Left
              </span>
              <span className="mt-1 block text-lg font-bold text-[#f3f7ff]">
                {progress
                  ? formatDuration(progress.remainingDurationSeconds)
                  : activeRoute?.durationLabel || 'N/A'}
              </span>
            </div>
          </div>

          {/* Live GPS Status */}
          <div className="rounded-2xl border border-[#1558c9]/25 bg-[#070b14] p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#c8dcff]">
                {navState === 'requesting_gps' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#7aa8f5]" />
                ) : (
                  <Crosshair className="h-3.5 w-3.5 text-[#7aa8f5]" />
                )}
                <span>
                  {userPosition
                    ? `Live GPS (±${userPosition.accuracy} m)`
                    : 'Waiting for GPS fix...'}
                </span>
              </span>
              <span className="text-[11px] text-[#9eb5de]">
                Travelled: {formatDistance(travelledMeters)}
              </span>
            </div>
            <p className="mt-1.5 truncate text-[11px] text-[#9eb5de]">
              Destination: {destLabel}
            </p>
          </div>

          {/* Upcoming Turns */}
          <div className="flex-1 rounded-2xl border border-[#1558c9]/25 bg-[#070b14] p-4">
            <h3 className="font-headline text-xs font-bold tracking-wider text-[#c8dcff]">
              Upcoming Turns
            </h3>
            <ul className="mt-3 space-y-2">
              {(progress?.upcomingSteps || []).length === 0 ? (
                <li className="text-xs text-[#9eb5de]">
                  Proceed to {destLabel}.
                </li>
              ) : (
                progress.upcomingSteps.map((step, idx) => (
                    <li
                      key={`${step.index}-${idx}`}
                      className="flex items-start gap-2.5 rounded-xl border border-[#1558c9]/20 bg-[#030407] p-2.5 text-xs"
                    >
                      <ManeuverIcon
                        maneuverType={step.maneuverType}
                        modifier={step.modifier}
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7aa8f5]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-[#f3f7ff]">
                          {step.instruction}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#9eb5de]">
                          {step.roadName} · {formatDistance(step.distanceMeters)}
                        </p>
                      </div>
                    </li>
                ))
              )}
            </ul>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[#1558c9]/20 bg-[#070b14] px-3 py-2 text-[11px] text-[#9eb5de]">
            <Navigation className="h-3.5 w-3.5 shrink-0 text-[#7aa8f5]" />
            <span>
              Guidance uses real browser GPS and OSRM steps. Map observations do
              not guarantee personal safety.
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
