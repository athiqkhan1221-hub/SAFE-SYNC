import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { Logo } from './Logo';

export function Footer({ onNavigate }) {
  return (
    <footer className="border-t border-[#1558c9]/20 bg-[#030407]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-3">
          <div className="space-y-4">
            <Logo onClick={() => onNavigate('landing')} />
            <p className="font-body text-sm leading-relaxed text-[#9eb5de]/85">
              SafeRoute AI Core MVP evaluates route alternatives using open
              geospatial evidence rather than relying solely on shortest
              distance.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="font-headline text-xs tracking-widest text-[#c8dcff]">
              Data &amp; Routing Sources
            </h3>
            <ul className="space-y-2 text-sm text-[#9eb5de]/80">
              <li>OpenStreetMap &amp; Nominatim Geocoding</li>
              <li>OSRM Public Driving Routing Engine</li>
              <li>Overpass API Geographic Facility Queries</li>
              <li>Browser W3C Geolocation API</li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="font-headline text-xs tracking-widest text-[#c8dcff]">
              Architecture &amp; Integrity
            </h3>
            <div className="rounded-xl border border-[#1558c9]/25 bg-[#070b14] p-4 text-xs leading-relaxed text-[#9eb5de]">
              <div className="mb-1.5 flex items-center gap-2 font-medium text-[#c8dcff]">
                <ShieldCheck className="h-4 w-4 text-[#7aa8f5]" />
                <span>Observation-Only MVP</span>
              </div>
              <p>
                Map observations reflect community-maintained OpenStreetMap data
                and do not constitute verified crime metrics or guarantees of
                personal safety.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-[#1558c9]/15 pt-6 text-xs text-[#667fab] sm:flex-row sm:items-center">
          <p>
            SafeRoute AI — Core Frontend MVP. Architected for future FastAPI,
            Google Gemini, and LangGraph orchestration.
          </p>
          <p>Map data &copy; OpenStreetMap contributors.</p>
        </div>
      </div>
    </footer>
  );
}
