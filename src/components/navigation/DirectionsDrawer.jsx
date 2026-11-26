import React from 'react';
import { MapPin } from 'lucide-react';
import { formatDistance, formatDuration } from '../../utils/geoUtils.js';
import { ManeuverIcon } from './ManeuverIcon.jsx';

export function DirectionsDrawer({ route, startLocation, destination }) {
  if (!route) return null;
  const steps = route.steps || [];

  return (
    <section
      aria-label="Turn-by-turn directions"
      className="animate-fade-slide-up rounded-2xl border border-[#1558c9]/35 bg-[#070b14] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1558c9]/20 pb-3">
        <div>
          <h3 className="font-headline text-sm font-bold tracking-wide text-[#f3f7ff]">
            Turn-by-Turn Directions — {route.shortName}
          </h3>
          <p className="mt-0.5 text-xs text-[#9eb5de]">
            {startLocation?.shortLabel || 'Origin'} →{' '}
            {destination?.shortLabel || 'Destination'} · {route.distanceLabel} (
            {route.durationLabel})
          </p>
        </div>
        <span className="rounded-full border border-[#1558c9]/40 bg-[#030407] px-2.5 py-1 text-[11px] text-[#c8dcff]">
          {steps.length} {steps.length === 1 ? 'step' : 'steps'}
        </span>
      </div>

      {steps.length === 0 ? (
        <p className="mt-3 text-xs text-[#9eb5de]">
          Detailed turn-by-turn steps were not provided by OSRM for this corridor.
        </p>
      ) : (
        <ol className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
          {steps.map((step, idx) => (
              <li
                key={`${step.index}-${idx}`}
                className="flex items-start gap-3 rounded-xl border border-[#1558c9]/20 bg-[#030407]/85 p-2.5 text-xs"
              >
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#1558c9]/40 bg-[#1558c9]/15 text-[#7aa8f5]">
                  <ManeuverIcon
                    maneuverType={step.maneuverType}
                    modifier={step.modifier}
                    className="h-3.5 w-3.5"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-[#f3f7ff]">
                    {step.instruction}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-[#9eb5de]">
                    <span>{step.roadName}</span>
                    {step.distanceMeters > 0 && (
                      <span>
                        {step.distanceLabel || formatDistance(step.distanceMeters)}
                      </span>
                    )}
                    {step.durationSeconds > 0 && (
                      <span>
                        {step.durationLabel || formatDuration(step.durationSeconds)}
                      </span>
                    )}
                  </div>
                </div>
              </li>
          ))}
        </ol>
      )}

      {destination && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#1558c9]/25 bg-[#030407] px-3 py-2 text-xs text-[#c8dcff]">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#7aa8f5]" />
          <span className="truncate">
            Destination: {destination.label || destination.shortLabel}
          </span>
        </div>
      )}
    </section>
  );
}
