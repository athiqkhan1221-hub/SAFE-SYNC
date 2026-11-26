import React from 'react';
import { Building2, Lightbulb, Shield, TrainFront } from 'lucide-react';

/**
 * Purely illustrative hero vector preview demonstrating how SafeRoute AI
 * contrasts shortest distance against mapped geographic infrastructure.
 */
export function RoutePreviewGraphic() {
  return (
    <div className="relative rounded-2xl border border-[#1558c9]/35 bg-[#070b14]/90 p-5 shadow-[0_24px_70px_rgba(21,88,201,0.18)] backdrop-blur-xl">
      {/* Top header */}
      <div className="mb-4 flex items-center justify-between border-b border-[#1558c9]/20 pb-3">
        <div>
          <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#7aa8f5]">
            Illustrative Spatial Preview
          </span>
          <h3 className="font-headline text-sm text-[#f3f7ff] mt-0.5">
            Multi-Corridor Facility Comparison
          </h3>
        </div>
        <span className="rounded-full border border-[#1558c9]/45 bg-[#1558c9]/15 px-2.5 py-1 text-[11px] font-medium text-[#c8dcff]">
          Night Context
        </span>
      </div>

      {/* Vector route visualization */}
      <div className="relative overflow-hidden rounded-xl border border-[#1558c9]/25 bg-[#030407] p-4">
        <svg
          viewBox="0 0 460 230"
          className="h-52 w-full sm:h-60"
          fill="none"
          aria-label="Route corridor visualization comparing primary civic route and shorter unlit alternative"
        >
          {/* Subtle coordinate grid */}
          <defs>
            <pattern
              id="sr-grid"
              width="28"
              height="28"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 28 0 L 0 0 0 28"
                fill="none"
                stroke="#1558C9"
                strokeOpacity="0.12"
                strokeWidth="1"
              />
            </pattern>
            <radialGradient id="sr-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1558C9" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#030407" stopOpacity="0" />
            </radialGradient>
          </defs>

          <rect width="460" height="230" fill="url(#sr-grid)" />
          <ellipse cx="235" cy="115" rx="190" ry="95" fill="url(#sr-glow)" />

          {/* Secondary / shortest corridor */}
          <path
            d="M 52 176 Q 178 158 240 144 T 408 54"
            stroke="#1558C9"
            strokeOpacity="0.35"
            strokeWidth="3"
            strokeDasharray="6 6"
          />

          {/* Primary recommended corridor glow */}
          <path
            d="M 52 176 C 102 104, 166 56, 245 64 C 318 72, 355 82, 408 54"
            stroke="#1558C9"
            strokeOpacity="0.26"
            strokeWidth="12"
            strokeLinecap="round"
          />

          {/* Primary recommended corridor core */}
          <path
            d="M 52 176 C 102 104, 166 56, 245 64 C 318 72, 355 82, 408 54"
            stroke="#7AA8F5"
            strokeWidth="3.2"
            strokeLinecap="round"
          />

          {/* Animated pulse along recommended route */}
          <path
            d="M 52 176 C 102 104, 166 56, 245 64 C 318 72, 355 82, 408 54"
            stroke="#F3F7FF"
            strokeOpacity="0.7"
            strokeWidth="2"
            strokeDasharray="8 40"
            strokeLinecap="round"
            className="animate-dash-flow"
          />

          {/* Mapped facility nodes along primary route */}
          <g>
            <circle cx="122" cy="96" r="14" fill="#1558C9" fillOpacity="0.18" />
            <circle cx="122" cy="96" r="5" fill="#1558C9" stroke="#C8DCFF" strokeWidth="1.5" />
            <circle cx="204" cy="64" r="14" fill="#1558C9" fillOpacity="0.18" />
            <circle cx="204" cy="64" r="5" fill="#1558C9" stroke="#C8DCFF" strokeWidth="1.5" />
            <circle cx="294" cy="70" r="14" fill="#1558C9" fillOpacity="0.18" />
            <circle cx="294" cy="70" r="5" fill="#1558C9" stroke="#C8DCFF" strokeWidth="1.5" />
            <circle cx="352" cy="74" r="12" fill="#1558C9" fillOpacity="0.18" />
            <circle cx="352" cy="74" r="4.5" fill="#7AA8F5" stroke="#030407" strokeWidth="1.2" />
          </g>

          {/* Start & Destination nodes */}
          <g>
            <circle cx="52" cy="176" r="11" fill="#1558C9" fillOpacity="0.3" />
            <circle cx="52" cy="176" r="6" fill="#1558C9" stroke="#F3F7FF" strokeWidth="2" />
            <text x="36" y="202" fill="#C8DCFF" fontSize="10" fontFamily="DM Sans, sans-serif">
              Origin
            </text>

            <circle cx="408" cy="54" r="11" fill="#1558C9" fillOpacity="0.35" />
            <circle cx="408" cy="54" r="6" fill="#F3F7FF" stroke="#1558C9" strokeWidth="2.5" />
            <text x="372" y="36" fill="#F3F7FF" fontSize="10" fontFamily="DM Sans, sans-serif">
              Destination
            </text>
          </g>
        </svg>
      </div>

      {/* Bottom metrics legend */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-[#1558c9]/20 bg-[#030407]/80 p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] text-[#9eb5de]">
            <Shield className="h-3.5 w-3.5 text-[#7aa8f5]" />
            <span>Police</span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#f3f7ff]">OSM Proximity</p>
        </div>
        <div className="rounded-lg border border-[#1558c9]/20 bg-[#030407]/80 p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] text-[#9eb5de]">
            <Building2 className="h-3.5 w-3.5 text-[#7aa8f5]" />
            <span>Hospitals</span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#f3f7ff]">Medical Access</p>
        </div>
        <div className="rounded-lg border border-[#1558c9]/20 bg-[#030407]/80 p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] text-[#9eb5de]">
            <Lightbulb className="h-3.5 w-3.5 text-[#7aa8f5]" />
            <span>Lighting</span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#f3f7ff]">Street Lamps</p>
        </div>
        <div className="rounded-lg border border-[#1558c9]/20 bg-[#030407]/80 p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] text-[#9eb5de]">
            <TrainFront className="h-3.5 w-3.5 text-[#7aa8f5]" />
            <span>Transit</span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#f3f7ff]">Public Hubs</p>
        </div>
      </div>
    </div>
  );
}
