import React from 'react';
import { Bot, Cpu, ShieldCheck } from 'lucide-react';

export function AIExplanationPanel({ explanation, loadingStage }) {
  if (loadingStage !== 'idle') {
    return (
      <section className="rounded-2xl border border-[#1558c9]/30 bg-[#070b14] p-5">
        <div className="flex items-center gap-2.5 text-sm text-[#c8dcff]">
          <Bot className="h-4 w-4 text-[#7aa8f5]" />
          <span>Synthesizing geographic evidence brief...</span>
        </div>
      </section>
    );
  }

  if (!explanation) return null;

  return (
    <section
      aria-label="Route Explanation Brief"
      className="animate-fade-slide-up rounded-2xl border border-[#1558c9]/45 bg-[#070b14] p-5 shadow-[0_12px_36px_rgba(21,88,201,0.14)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1558c9]/20 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#1558c9]/45 bg-[#1558c9]/20 text-[#7aa8f5]">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-headline text-sm font-bold tracking-wide text-[#f3f7ff]">
              SafeRoute Intelligence Brief
            </h3>
            <p className="text-[11px] text-[#9eb5de]">
              {explanation.engineMeta?.label}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1558c9]/35 bg-[#030407] px-2.5 py-1 text-[10px] font-medium text-[#7aa8f5]">
          <Cpu className="h-3 w-3" />
          <span>MVP Evidence Engine</span>
        </span>
      </div>

      <div className="mt-4 space-y-3">
        <h4 className="text-sm font-semibold text-[#f3f7ff]">
          {explanation.headline}
        </h4>

        <div className="space-y-2.5 text-sm leading-relaxed text-[#c8dcff]">
          {explanation.paragraphs.map((text, idx) => (
            <p key={idx}>{text}</p>
          ))}
        </div>

        {/* Evidence Chips */}
        {explanation.highlights?.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {explanation.highlights.map((chip) => (
              <span
                key={chip}
                className="rounded-lg border border-[#1558c9]/30 bg-[#030407] px-2.5 py-1 text-[11px] text-[#9eb5de]"
              >
                {chip}
              </span>
            ))}
          </div>
        )}

        {/* Mandatory Accuracy Disclaimer */}
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#1558c9]/25 bg-[#030407]/85 p-3 text-xs leading-relaxed text-[#9eb5de]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#7aa8f5]" />
          <p>{explanation.disclaimer}</p>
        </div>
      </div>
    </section>
  );
}
