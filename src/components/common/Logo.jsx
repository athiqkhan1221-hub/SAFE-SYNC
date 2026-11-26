import React from 'react';

export function Logo({ compact = false, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group inline-flex items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1558c9] rounded-lg"
    >
      <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#1558c9]/45 bg-[#070b14] shadow-[0_0_20px_rgba(21,88,201,0.22)] transition-all duration-300 group-hover:border-[#1558c9] group-hover:shadow-[0_0_26px_rgba(21,88,201,0.45)]">
        <svg
          viewBox="0 0 40 40"
          className="h-6 w-6"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M20 4L33 9.5V19.5C33 27.6 27.4 34 20 36.2C12.6 34 7 27.6 7 19.5V9.5L20 4Z"
            fill="#0A1428"
            stroke="#1558C9"
            strokeWidth="2"
          />
          <path
            d="M13.5 25.5C13.5 20.5 17.5 20.5 20 17.5C22.5 14.5 26.5 14.5 26.5 11.5"
            stroke="#7AA8F5"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle
            cx="13.5"
            cy="25.5"
            r="2.2"
            fill="#1558C9"
            stroke="#F3F7FF"
            strokeWidth="1.2"
          />
          <circle
            cx="26.5"
            cy="11.5"
            r="2.2"
            fill="#F3F7FF"
            stroke="#1558C9"
            strokeWidth="1.4"
          />
        </svg>
      </div>

      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-headline text-base sm:text-lg font-bold tracking-wider text-[#f3f7ff]">
            SafeRoute <span className="text-[#7aa8f5]">AI</span>
          </span>
          <span className="font-body text-[10px] uppercase tracking-[0.22em] text-[#9eb5de]/80 mt-1">
            Geographic Intelligence
          </span>
        </div>
      )}
    </button>
  );
}
