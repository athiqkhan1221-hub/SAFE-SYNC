import React from 'react';
import { GitFork, MapPinned, Radar, Sparkles } from 'lucide-react';

const STEPS = [
  {
    step: '01',
    title: 'Set Origin, Destination & Time Context',
    description:
      'Enter any global location or use browser GPS coordinates. Choose Daytime or Nighttime travel to adjust how mapped street lighting and public infrastructure are weighed.',
    icon: MapPinned,
  },
  {
    step: '02',
    title: 'Generate OSRM Route Alternatives',
    description:
      'Query the public OSRM routing engine to retrieve real drivable corridors, exact distances, travel durations, and named road segments—never synthetic approximations.',
    icon: GitFork,
  },
  {
    step: '03',
    title: 'Audit OpenStreetMap Safety Context',
    description:
      'Query Overpass API along each route corridor for mapped police stations, hospitals, clinics, public transit stops, civic amenities, and streetlight nodes.',
    icon: Radar,
  },
  {
    step: '04',
    title: 'Review Transparent Evidence Briefs',
    description:
      'Compare every route side by side with an experimental route-support breakdown, clear data coverage limitations, and an architecture ready for future Gemini intelligence.',
    icon: Sparkles,
  },
];

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="border-b border-[#1558c9]/20 bg-[#030407] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-3">
          <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[#7aa8f5]">
            Methodology
          </span>
          <h2 className="font-headline text-2xl font-bold text-[#f3f7ff] sm:text-3xl">
            How SafeRoute AI Evaluates Corridors
          </h2>
          <p className="font-body text-sm leading-relaxed text-[#9eb5de] sm:text-base">
            Every recommendation is grounded in verifiable open-source routing
            and geographic data, transparently surfacing both what is mapped and
            where OpenStreetMap coverage ends.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.step}
                className="group relative flex flex-col justify-between rounded-2xl border border-[#1558c9]/25 bg-[#070b14] p-6 transition-all duration-300 hover:border-[#1558c9]/65 hover:shadow-[0_12px_36px_rgba(21,88,201,0.16)]"
              >
                <div>
                  <div className="mb-5 flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#1558c9]/40 bg-[#1558c9]/15 text-[#7aa8f5] transition-colors group-hover:bg-[#1558c9] group-hover:text-[#f3f7ff]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-headline text-sm font-bold text-[#1558c9]/70">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="font-body text-base font-semibold text-[#f3f7ff]">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#9eb5de]/90">
                    {item.description}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
