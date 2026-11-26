import React from 'react';
import {
  Cpu,
  Eye,
  Layers,
  MoonStar,
  Scale,
  ShieldAlert,
} from 'lucide-react';

const FEATURES = [
  {
    title: 'Beyond Shortest-Path Routing',
    description:
      'Traditional navigation optimizes strictly for minimum distance or minutes. SafeRoute AI weighs facility proximity, lighting observations, and road metadata alongside travel efficiency.',
    icon: Scale,
  },
  {
    title: 'Day & Night Context Weighting',
    description:
      'Switch between Daytime and Nighttime travel modes to dynamically adapt how mapped streetlight density and public civic hubs factor into route comparison.',
    icon: MoonStar,
  },
  {
    title: 'Honest Data Coverage Boundaries',
    description:
      'Community-maintained OSM data is never complete. Unmapped streetlights do not imply darkness, and unverified operating hours or missing data are explicitly flagged.',
    icon: ShieldAlert,
  },
  {
    title: 'Interactive Multi-Layer Map',
    description:
      'Inspect OSRM route geometries directly on Leaflet with OpenStreetMap tiles, distinct facility markers, corridor legends, and click-to-select alternative paths.',
    icon: Layers,
  },
  {
    title: 'Evidence-First Scoring',
    description:
      'Every numerical metric is clearly presented as an Experimental Route-Support Score derived from geographic observations—never a fabricated crime percentage.',
    icon: Eye,
  },
  {
    title: 'Architected for Agentic AI',
    description:
      'Service modules and explanation contracts are cleanly decoupled so a FastAPI backend with Google Gemini tool calling and LangGraph agents can attach seamlessly.',
    icon: Cpu,
  },
];

export function SafetyPrinciplesSection({ onStartPlanning }) {
  return (
    <section
      id="safety-principles"
      className="bg-[#030407] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-3">
            <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[#7aa8f5]">
              Core Capabilities
            </span>
            <h2 className="font-headline text-2xl font-bold text-[#f3f7ff] sm:text-3xl">
              Built for Real-World Geospatial Reliability
            </h2>
            <p className="font-editorial text-lg italic text-[#c8dcff]/85">
              &ldquo;Transparent geographic intelligence empowers better
              decisions without creating false certainty.&rdquo;
            </p>
          </div>

          <button
            type="button"
            onClick={onStartPlanning}
            className="inline-flex shrink-0 items-center justify-center rounded-xl border border-[#1558c9] bg-[#1558c9]/15 px-5 py-2.5 text-sm font-medium text-[#f3f7ff] transition-all hover:bg-[#1558c9]"
          >
            Launch Route Planner
          </button>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-2xl border border-[#1558c9]/25 bg-[#070b14]/80 p-6 transition-colors hover:border-[#1558c9]/55"
              >
                <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#1558c9]/35 bg-[#1558c9]/15 text-[#7aa8f5]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-body text-base font-semibold text-[#f3f7ff]">
                  {feat.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#9eb5de]/90">
                  {feat.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
