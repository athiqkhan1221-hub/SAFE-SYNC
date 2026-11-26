import React from 'react';
import { AlertCircle, X } from 'lucide-react';

export function ErrorBanner({ title, message, onDismiss, actionLabel, onAction }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="animate-fade-slide-up rounded-xl border border-[#1558c9]/55 bg-[#1558c9]/15 p-3.5 text-sm text-[#dce8ff]"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#7aa8f5]" />
        <div className="flex-1 space-y-1">
          {title && (
            <p className="font-medium text-[#f3f7ff]">{title}</p>
          )}
          <p className="text-xs leading-relaxed text-[#c8dcff]">{message}</p>
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="mt-1 inline-flex items-center rounded-lg border border-[#1558c9]/50 bg-[#070b14] px-2.5 py-1 text-xs font-medium text-[#c8dcff] transition-colors hover:border-[#1558c9] hover:text-white"
            >
              {actionLabel}
            </button>
          )}
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss message"
            className="rounded-md p-1 text-[#9eb5de] transition-colors hover:bg-[#1558c9]/25 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
