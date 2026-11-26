import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Crosshair,
  MoonStar,
  RotateCcw,
  Send,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  AgentMessageBubble,
  LiveAgentActivityCard,
} from './AgentMessageBubble.jsx';
import { ErrorBanner } from '../common/ErrorBanner.jsx';

const STARTER_PROMPTS = [
  'Find a safer route from Tambaram to Chennai Central.',
  'Find a safer route from Guindy to Tambaram at night.',
  'Use my current location to go to Guindy.',
];

const FOLLOWUP_CHIPS = [
  'I am travelling at night. Compare the available routes.',
  'Are there any hospitals near my route?',
  'Why did you recommend this route?',
  'Find another route.',
  'Change my destination to Guindy.',
  'The route search failed. Can you try again?',
];

export function AgentChatPanel({
  messages,
  isThinking,
  liveActivity,
  agentState,
  backendStatus,
  locatingGps,
  geoError,
  onClearGeoError,
  onSendMessage,
  onGrantBrowserGps,
  onNewJourney,
}) {
  const [input, setInput] = useState('');
  const scrollEndRef = useRef(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking, liveActivity]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || isThinking) return;
    setInput('');
    onSendMessage(text);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const hasConversation = messages.length > 0;

  return (
    <section
      aria-label="SafeRoute AI Conversational Agent"
      className="flex h-[580px] flex-col overflow-hidden rounded-2xl border border-[#1558c9]/35 bg-[#030407] shadow-[0_18px_50px_rgba(3,4,7,0.85)] sm:h-[640px]"
    >
      {/* Top Chat Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1558c9]/25 bg-[#070b14] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#1558c9]/50 bg-[#1558c9]/20 text-[#7aa8f5]">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-headline text-sm font-bold tracking-wide text-[#f3f7ff]">
              SafeRoute Orchestrator Agent
            </h2>
            <div className="flex items-center gap-2 text-[11px] text-[#9eb5de]">
              <span>
                {!backendStatus.checked
                  ? 'Checking FastAPI backend...'
                  : !backendStatus.reachable
                    ? 'Backend offline (start uvicorn on :8000)'
                    : backendStatus.geminiConfigured
                      ? `Gemini (${backendStatus.model}) · Function Calling Active`
                      : 'Backend connected · Set GEMINI_API_KEY in backend/.env'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {agentState?.travel_mode && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#1558c9]/35 bg-[#030407] px-2.5 py-1 text-[10px] font-medium text-[#c8dcff]">
              {agentState.travel_mode === 'night' ? (
                <MoonStar className="h-3 w-3 text-[#7aa8f5]" />
              ) : (
                <Sun className="h-3 w-3 text-[#7aa8f5]" />
              )}
              <span>
                {agentState.travel_mode === 'night' ? 'Night Mode' : 'Day Mode'}
              </span>
            </span>
          )}

          {hasConversation && (
            <button
              type="button"
              onClick={onNewJourney}
              className="inline-flex items-center gap-1 rounded-lg border border-[#1558c9]/35 bg-[#030407] px-2.5 py-1 text-[11px] text-[#c8dcff] transition-colors hover:border-[#1558c9] hover:text-white"
            >
              <RotateCcw className="h-3 w-3 text-[#7aa8f5]" />
              <span>New Journey</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Journey Context Bar */}
      {(agentState?.start_label || agentState?.destination_label) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[#1558c9]/15 bg-[#030407] px-4 py-2 text-[11px] text-[#9eb5de]">
          {agentState.start_label && (
            <span className="rounded-md border border-[#1558c9]/25 bg-[#070b14] px-2 py-0.5">
              Start: <strong className="text-[#f3f7ff]">{agentState.start_label}</strong>
            </span>
          )}
          {agentState.destination_label && (
            <span className="rounded-md border border-[#1558c9]/25 bg-[#070b14] px-2 py-0.5">
              Destination:{' '}
              <strong className="text-[#f3f7ff]">{agentState.destination_label}</strong>
            </span>
          )}
          {typeof agentState.routes_count === 'number' && agentState.routes_count > 0 && (
            <span className="rounded-md border border-[#1558c9]/25 bg-[#070b14] px-2 py-0.5 text-[#7aa8f5]">
              {agentState.routes_count} route{agentState.routes_count === 1 ? '' : 's'} active
            </span>
          )}
        </div>
      )}

      {/* Message Stream */}
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
        {!hasConversation ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#1558c9]/45 bg-[#1558c9]/15 text-[#7aa8f5] shadow-[0_0_28px_rgba(21,88,201,0.22)]">
              <Sparkles className="h-6 w-6" />
            </div>
            <h3 className="font-headline text-xl font-bold text-[#f3f7ff]">
              Your Journey. Your Safety.
            </h3>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-[#9eb5de]">
              Ask me in natural language to plan routes, audit nearby hospitals,
              clinics, police stations, and streetlights via OpenStreetMap, or
              compare options for day or night travel.
            </p>

            <div className="mt-6 grid w-full max-w-md gap-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  disabled={isThinking}
                  className="rounded-xl border border-[#1558c9]/30 bg-[#070b14] px-3.5 py-2.5 text-left text-xs text-[#c8dcff] transition-all hover:border-[#1558c9] hover:bg-[#1558c9]/15 hover:text-[#f3f7ff]"
                >
                  &ldquo;{prompt}&rdquo;
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg) => (
              <AgentMessageBubble
                key={msg.id}
                message={msg}
                onGrantBrowserGps={onGrantBrowserGps}
                locatingGps={locatingGps}
              />
            ))}
            {isThinking && <LiveAgentActivityCard activity={liveActivity} />}
            <div ref={scrollEndRef} />
          </>
        )}
      </div>

      {/* Geo Error Banner */}
      {geoError && (
        <div className="px-4 pb-2">
          <ErrorBanner
            title="GPS Access Notice"
            message={geoError}
            onDismiss={onClearGeoError}
          />
        </div>
      )}

      {/* Quick Follow-Up Suggestions */}
      {hasConversation && !isThinking && (
        <div className="flex gap-1.5 overflow-x-auto border-t border-[#1558c9]/15 bg-[#030407] px-4 py-2">
          {FOLLOWUP_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => onSendMessage(chip)}
              className="shrink-0 rounded-full border border-[#1558c9]/30 bg-[#070b14] px-3 py-1 text-[11px] text-[#9eb5de] transition-colors hover:border-[#1558c9] hover:text-[#f3f7ff]"
            >
              {chip}
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-[#1558c9]/25 bg-[#070b14] p-3"
      >
        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={onGrantBrowserGps}
            disabled={locatingGps || isThinking}
            title="Share browser GPS location with agent"
            aria-label="Share browser GPS location"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#1558c9]/40 bg-[#030407] text-[#7aa8f5] transition-colors hover:border-[#1558c9] hover:text-white disabled:opacity-50"
          >
            <Crosshair className="h-4 w-4" />
          </button>

          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask SafeRoute AI (e.g. 'Find a safer route from Tambaram to Chennai Central')..."
            className="max-h-28 min-h-[40px] flex-1 resize-none rounded-xl border border-[#1558c9]/35 bg-[#030407] px-3.5 py-2.5 text-sm text-[#f3f7ff] placeholder-[#667fab] focus:border-[#1558c9] focus:outline-none"
          />

          <button
            type="submit"
            disabled={!input.trim() || isThinking}
            aria-label="Send message"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1558c9] px-4 text-xs font-semibold text-[#f3f7ff] shadow-[0_0_20px_rgba(21,88,201,0.35)] transition-all hover:bg-[#1e66e0] disabled:cursor-not-allowed disabled:bg-[#1558c9]/35 disabled:shadow-none"
          >
            <Send className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
      </form>
    </section>
  );
}
