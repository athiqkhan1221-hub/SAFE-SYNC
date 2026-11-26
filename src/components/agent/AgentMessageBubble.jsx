import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Loader2,
  User,
  Wrench,
} from 'lucide-react';

function renderFormattedText(text) {
  const lines = String(text || '').split('\n');
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={idx} className="h-2" />;
    }

    // Simple bold (**text**) inline renderer
    const parts = line.split(/(\*\*[^*]+\*\*)/g).map((part, pIdx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={pIdx} className="font-semibold text-[#f3f7ff]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={pIdx}>{part}</React.Fragment>;
    });

    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      return (
        <div key={idx} className="flex items-start gap-2 pl-1">
          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#7aa8f5]" />
          <span>{parts}</span>
        </div>
      );
    }

    return <p key={idx}>{parts}</p>;
  });
}

export function AgentMessageBubble({
  message,
  onGrantBrowserGps,
  locatingGps,
}) {
  const [traceOpen, setTraceOpen] = useState(false);
  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <div className="flex justify-end gap-2.5">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-[#1558c9]/50 bg-[#1558c9]/22 px-4 py-2.5 text-sm leading-relaxed text-[#f3f7ff]">
          {message.content}
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#1558c9]/40 bg-[#070b14] text-[#c8dcff]">
          <User className="h-4 w-4" />
        </div>
      </div>
    );
  }

  const toolCalls = message.toolCalls || [];
  const isKeyMissing = message.status === 'missing_gemini_api_key';
  const isError = message.status === 'error';

  return (
    <div className="flex items-start gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#1558c9]/50 bg-[#1558c9]/20 text-[#7aa8f5] shadow-[0_0_16px_rgba(21,88,201,0.2)]">
        <Bot className="h-4 w-4" />
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
        {/* Collapsible Agent Tool Execution Trace */}
        {toolCalls.length > 0 && (
          <div className="rounded-xl border border-[#1558c9]/25 bg-[#030407]/85">
            <button
              type="button"
              onClick={() => setTraceOpen((v) => !v)}
              className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-[#9eb5de] transition-colors hover:text-[#f3f7ff]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Wrench className="h-3.5 w-3.5 text-[#7aa8f5]" />
                <span>
                  Executed {toolCalls.length}{' '}
                  {toolCalls.length === 1 ? 'tool' : 'tools'}:{' '}
                  <span className="text-[#c8dcff]">
                    {toolCalls.map((t) => t.tool_name).join(' → ')}
                  </span>
                </span>
              </span>
              {traceOpen ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#7aa8f5]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#7aa8f5]" />
              )}
            </button>

            {traceOpen && (
              <div className="space-y-1.5 border-t border-[#1558c9]/20 px-3 py-2.5 text-[11px]">
                {toolCalls.map((tc) => (
                  <div
                    key={tc.step}
                    className="rounded-lg border border-[#1558c9]/20 bg-[#070b14] p-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#7aa8f5]">
                        #{tc.step} {tc.tool_name}
                      </span>
                      <span className="rounded border border-[#1558c9]/35 px-1.5 py-0.5 text-[10px] text-[#c8dcff]">
                        {tc.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[#9eb5de]">{tc.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Assistant Message Body */}
        <div
          className={`rounded-2xl rounded-tl-sm border px-4 py-3 text-sm leading-relaxed ${
            isKeyMissing || isError
              ? 'border-[#1558c9]/60 bg-[#1558c9]/15 text-[#dce8ff]'
              : 'border-[#1558c9]/25 bg-[#070b14] text-[#c8dcff]'
          }`}
        >
          {(isKeyMissing || isError) && (
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#f3f7ff]">
              <AlertTriangle className="h-4 w-4 text-[#7aa8f5]" />
              <span>
                {isKeyMissing
                  ? 'Backend Configuration Required'
                  : 'Agent Notice'}
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            {renderFormattedText(message.content)}
          </div>

          {/* Explicit Browser GPS Permission Prompt */}
          {message.requiresGpsPermission && (
            <div className="mt-3 rounded-xl border border-[#1558c9]/45 bg-[#030407] p-3">
              <p className="text-xs text-[#c8dcff]">
                {message.gpsPermissionReason ||
                  'SafeRoute AI needs your explicit browser permission to read your current GPS location.'}
              </p>
              <button
                type="button"
                onClick={onGrantBrowserGps}
                disabled={locatingGps}
                className="mt-2.5 inline-flex items-center gap-2 rounded-xl bg-[#1558c9] px-3.5 py-2 text-xs font-semibold text-[#f3f7ff] transition-colors hover:bg-[#1e66e0] disabled:opacity-60"
              >
                {locatingGps ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Crosshair className="h-3.5 w-3.5" />
                )}
                <span>
                  {locatingGps
                    ? 'Requesting GPS...'
                    : 'Allow Browser GPS & Continue'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function LiveAgentActivityCard({ activity }) {
  if (!activity || activity.length === 0) {
    return (
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#1558c9]/50 bg-[#1558c9]/20 text-[#7aa8f5]">
          <Loader2 className="h-4 w-4 animate-spin" />
        </div>
        <div className="rounded-2xl border border-[#1558c9]/30 bg-[#070b14] px-4 py-3 text-xs text-[#c8dcff]">
          Understanding request &amp; planning tool execution...
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#1558c9]/50 bg-[#1558c9]/20 text-[#7aa8f5]">
        <Loader2 className="h-4 w-4 animate-spin" />
      </div>
      <div className="flex-1 space-y-1.5 rounded-2xl border border-[#1558c9]/35 bg-[#070b14] p-3.5">
        <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7aa8f5]">
          SafeRoute AI Agent Executing
        </span>
        {activity.map((step, idx) => (
          <div
            key={`${step.stage}-${idx}`}
            className="flex items-start gap-2 text-xs text-[#c8dcff]"
          >
            {step.status === 'in_progress' ? (
              <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-[#7aa8f5]" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7aa8f5]" />
            )}
            <div className="min-w-0 flex-1">
              <span className="font-medium text-[#f3f7ff]">{step.label}</span>
              {step.detail && (
                <span className="ml-1.5 text-[11px] text-[#9eb5de]">
                  — {step.detail}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
