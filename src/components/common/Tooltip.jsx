import React, { useState } from 'react';
import { HelpCircle } from 'lucide-react';

export function Tooltip({ content, children, label = 'More information' }) {
  const [open, setOpen] = useState(false);

  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-label={label}
        className="inline-flex items-center text-[#7aa8f5] transition-colors hover:text-[#c8dcff] focus:outline-none"
      >
        {children || <HelpCircle className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 rounded-xl border border-[#1558c9]/50 bg-[#070b14] p-3 text-left text-xs leading-relaxed text-[#c8dcff] shadow-[0_14px_34px_rgba(3,4,7,0.92)]"
        >
          {content}
        </span>
      )}
    </span>
  );
}
