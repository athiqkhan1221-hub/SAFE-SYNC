import React from 'react';
import {
  Building2,
  Bus,
  Eye,
  EyeOff,
  Home,
  Lightbulb,
  Shield,
  Stethoscope,
} from 'lucide-react';

const LEGEND_ITEMS = [
  { key: 'police', label: 'Police', icon: Shield },
  { key: 'hospital', label: 'Hospitals', icon: Building2 },
  { key: 'clinic', label: 'Clinics', icon: Stethoscope },
  { key: 'streetlight', label: 'Streetlights', icon: Lightbulb },
  { key: 'bus_stop', label: 'Bus Stops', icon: Bus },
  { key: 'shelter', label: 'Shelters', icon: Home },
];

export function MapLegend({ visibleLayers, onToggleLayer, counts }) {
  return (
    <div className="rounded-xl border border-[#1558c9]/35 bg-[#030407]/92 p-2.5 backdrop-blur-md shadow-[0_12px_30px_rgba(3,4,7,0.85)]">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7aa8f5]">
          300 m Corridor Layers
        </span>
        <div className="flex items-center gap-3 text-[10px] text-[#9eb5de]">
          <span className="inline-flex items-center gap-1">
            <span className="h-0.5 w-4 rounded bg-[#7aa8f5]" />
            Selected
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-0.5 w-4 border-t border-dashed border-[#3c7be4]" />
            Alt
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {LEGEND_ITEMS.map(({ key, label, icon: Icon }) => {
          const active = visibleLayers[key];
          const count = counts?.[key];

          return (
            <button
              key={key}
              type="button"
              onClick={() => onToggleLayer(key)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] transition-all ${
                active
                  ? 'border-[#1558c9]/60 bg-[#1558c9]/20 text-[#f3f7ff]'
                  : 'border-[#1558c9]/20 bg-[#070b14] text-[#667fab] hover:text-[#9eb5de]'
              }`}
            >
              <Icon className="h-3 w-3 text-[#7aa8f5]" />
              <span>{label}</span>
              {typeof count === 'number' && (
                <span className="text-[10px] text-[#9eb5de]">({count})</span>
              )}
              {active ? (
                <Eye className="h-2.5 w-2.5 text-[#7aa8f5]" />
              ) : (
                <EyeOff className="h-2.5 w-2.5 text-[#667fab]" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
