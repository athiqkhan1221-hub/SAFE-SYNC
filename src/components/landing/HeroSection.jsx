import React from 'react';
import { ArrowRight, Compass, MapPin } from 'lucide-react';
import { RoutePreviewGraphic } from './RoutePreviewGraphic';

export function HeroSection({ onStartPlanning, onExploreHowItWorks }) {
  return (
    <section className="relative overflow-hidden border-b border-[#1558c9]/20 bg-[#030407] py-16 sm:py-24 lg:py-28">
      {/* Animated subtle map-inspired grid & radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
      >
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(21,88,201,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(21,88,201,0.18) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
            maskImage:
              'radial-gradient(ellipse at 50% 35%, black 30%, transparent 78%)',
            WebkitMaskImage:
              'radial-gradient(ellipse at 50% 35%, black 30%, transparent 78%)',
          }}
        />
        <div className="absolute -top-40 left-1/2 h-[480px] w-[760px] -translate-x-1/2 rounded-full bg-[#1558c9]/15 blur-[130px]" />
      </div>

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        {/* Left Hero Copy */}
        <div className="space-y-7 lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#1558c9]/40 bg-[#070b14] px-3.5 py-1.5 text-xs font-medium text-[#c8dcff]">
            <MapPin className="h-3.5 w-3.5 text-[#7aa8f5]" />
            <span>OpenStreetMap · OSRM · Overpass Geographic Audit</span>
          </div>

          <h1 className="font-headline text-4xl font-bold leading-[1.12] tracking-wide text-[#f3f7ff] sm:text-5xl lg:text-6xl">
            Your Journey.
            <span className="block text-[#7aa8f5]">Your Safety.</span>
          </h1>

          <p className="font-editorial text-xl italic leading-relaxed text-[#c8dcff]/90 sm:text-2xl">
            &ldquo;Navigation should measure more than minutes—it should surface
            the civic context around every corridor.&rdquo;
          </p>

          <p className="font-body max-w-xl text-base leading-relaxed text-[#9eb5de] sm:text-lg">
            Find smarter routes with safety-aware navigation powered by
            geographic intelligence.
          </p>

          <div className="flex flex-col gap-3.5 pt-2 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={onStartPlanning}
              className="group inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#1558c9] px-6 py-3.5 text-sm font-semibold text-[#f3f7ff] shadow-[0_0_28px_rgba(21,88,201,0.45)] transition-all duration-200 hover:bg-[#1e66e0] hover:shadow-[0_0_36px_rgba(21,88,201,0.65)]"
            >
              <span>Find a Safe Route</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={onExploreHowItWorks}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#1558c9]/45 bg-[#070b14]/90 px-6 py-3.5 text-sm font-medium text-[#c8dcff] transition-all duration-200 hover:border-[#1558c9] hover:bg-[#1558c9]/15 hover:text-[#f3f7ff]"
            >
              <Compass className="h-4 w-4 text-[#7aa8f5]" />
              <span>Explore How It Works</span>
            </button>
          </div>
        </div>

        {/* Right Route Visualization */}
        <div className="lg:col-span-6">
          <RoutePreviewGraphic />
        </div>
      </div>
    </section>
  );
}
