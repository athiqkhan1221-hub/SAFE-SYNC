import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Menu,
  Plus,
  Send,
  Shield,
  Siren,
} from 'lucide-react';
import { useConversations } from '../../hooks/useConversations.js';
import { useLiveNavigation } from '../../hooks/useLiveNavigation.js';
import { ChatSidebar } from './ChatSidebar.jsx';
import { ChatMessage } from './ChatMessage.jsx';
import { LiveAgentActivityCard } from '../agent/AgentMessageBubble.jsx';
import { ErrorBanner } from '../common/ErrorBanner.jsx';
import { LiveNavigationOverlay } from '../navigation/LiveNavigationOverlay.jsx';
import { EmergencySOSModal } from '../navigation/EmergencySOSModal.jsx';

const WELCOME_SUGGESTIONS = [
  'What is the safest available route from Tambaram to Chennai Central at night?',
  'Hi, what can you do?',
  'I want to travel from my current location to Guindy.',
  'Explain what an AI agent is.',
];

export function ChatWorkspace() {
  const {
    conversations,
    activeConversation,
    isThinking,
    liveActivity,
    backendStatus,
    locatingGps,
    geoError,
    clearGeoError,
    startNewChat,
    selectConversation,
    deleteConversation,
    sendMessage,
    grantBrowserGpsAndContinue,
    selectRouteInMessage,
  } = useConversations();

  const [input, setInput] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const bottomRef = useRef(null);

  const messages = useMemo(
    () => activeConversation.messages || [],
    [activeConversation.messages]
  );
  const hasMessages = messages.length > 0;
  const hasAnyInlineMap = messages.some((m) => m.mapState?.showMap);
  const latestMapState = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (
        messages[i]?.mapState?.showMap &&
        messages[i]?.mapState?.routes?.length > 0
      ) {
        return messages[i].mapState;
      }
    }
    return null;
  }, [messages]);

  const {
    navState,
    activeMapState,
    activeRoute,
    userPosition,
    progress,
    travelledMeters,
    startedAt,
    endedAt,
    deviationWarning,
    recalculationNotice,
    navError,
    isOnline,
    voiceEnabled,
    voiceSupported,
    toggleVoice,
    startNavigation,
    endNavigation,
  } = useLiveNavigation({
    initialMapState: latestMapState,
    sessionId: activeConversation.id,
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isThinking, liveActivity.length]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || isThinking) return;
    setInput('');
    sendMessage(text);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#030407] text-[#f3f7ff]">
      {/* Left ChatGPT-Style Sidebar */}
      <ChatSidebar
        conversations={conversations}
        activeId={activeConversation.id}
        onSelect={selectConversation}
        onNewChat={startNewChat}
        onDelete={deleteConversation}
        backendStatus={backendStatus}
        mobileOpen={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
      />

      {/* Main Conversational Canvas */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Minimal Top Header */}
        <header className="flex items-center justify-between border-b border-[#1558c9]/20 bg-[#030407]/90 px-4 py-3 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open conversations sidebar"
              className="rounded-lg border border-[#1558c9]/35 bg-[#070b14] p-2 text-[#c8dcff] hover:border-[#1558c9] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2">
              <span className="font-headline text-base font-bold tracking-wider text-[#f3f7ff]">
                SafeRoute <span className="text-[#7aa8f5]">AI</span>
              </span>
              <span className="hidden rounded-full border border-[#1558c9]/35 bg-[#070b14] px-2.5 py-0.5 text-[10px] font-medium text-[#9eb5de] sm:inline-block">
                Safety Navigation Agent
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSosOpen(true)}
              aria-label="Emergency SOS"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1558c9]/60 bg-[#1558c9]/15 px-3 py-1.5 text-xs font-semibold text-[#f3f7ff] transition-colors hover:bg-[#1558c9]"
            >
              <Siren className="h-3.5 w-3.5 text-[#7aa8f5]" />
              <span>SOS</span>
            </button>

            <button
              type="button"
              onClick={startNewChat}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1558c9]/35 bg-[#070b14] px-3 py-1.5 text-xs font-medium text-[#c8dcff] transition-colors hover:border-[#1558c9] hover:text-white lg:hidden"
            >
              <Plus className="h-3.5 w-3.5 text-[#7aa8f5]" />
              <span>New chat</span>
            </button>
          </div>
        </header>

        {/* Scrollable Chat Area (NO map on initial screen!) */}
        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          {!hasMessages ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center text-center">
              <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#1558c9]/50 bg-[#1558c9]/15 text-[#7aa8f5] shadow-[0_0_32px_rgba(21,88,201,0.28)]">
                <Shield className="h-7 w-7" />
              </div>

              <h1 className="font-headline text-3xl font-bold tracking-wide text-[#f3f7ff] sm:text-4xl">
                How can I help your journey?
              </h1>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#9eb5de]">
                Ask me any question, or request a route to inspect real
                OpenStreetMap hospitals, clinics, police stations, and street
                lighting along available corridors.
              </p>

              <div className="mt-8 grid w-full gap-2.5 sm:grid-cols-2">
                {WELCOME_SUGGESTIONS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    disabled={isThinking}
                    className="rounded-2xl border border-[#1558c9]/30 bg-[#070b14] p-3.5 text-left text-xs leading-relaxed text-[#c8dcff] transition-all hover:border-[#1558c9] hover:bg-[#1558c9]/15 hover:text-[#f3f7ff]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div
              className={`mx-auto space-y-6 pb-4 ${
                hasAnyInlineMap ? 'max-w-4xl' : 'max-w-3xl'
              }`}
            >
              {messages.map((msg) => (
                <ChatMessage
                  key={msg.id}
                  message={msg}
                  onSelectRoute={selectRouteInMessage}
                  onRetryAudit={(promptText) =>
                    sendMessage(
                      promptText ||
                        'The route or facility check failed. Can you try again?'
                    )
                  }
                  onGrantBrowserGps={grantBrowserGpsAndContinue}
                  onStartNavigation={(mapStateSnapshot) =>
                    startNavigation(mapStateSnapshot)
                  }
                  locatingGps={locatingGps}
                />
              ))}

              {isThinking && <LiveAgentActivityCard activity={liveActivity} />}
              <div ref={bottomRef} />
            </div>
          )}
        </main>

        {/* Bottom ChatGPT-Style Message Composer */}
        <footer className="border-t border-[#1558c9]/15 bg-[#030407] px-4 pb-4 pt-3 sm:px-6">
          <div className="mx-auto max-w-3xl space-y-2">
            {geoError && (
              <ErrorBanner
                title="GPS Access Notice"
                message={geoError}
                onDismiss={clearGeoError}
              />
            )}

            <form
              onSubmit={handleSubmit}
              className="flex items-end gap-2 rounded-2xl border border-[#1558c9]/40 bg-[#070b14] p-2 shadow-[0_12px_36px_rgba(3,4,7,0.85)] focus-within:border-[#1558c9]"
            >
              <button
                type="button"
                onClick={grantBrowserGpsAndContinue}
                disabled={locatingGps || isThinking}
                title="Share current browser GPS location"
                aria-label="Share current browser GPS location"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#1558c9]/30 bg-[#030407] text-[#7aa8f5] transition-colors hover:border-[#1558c9] hover:text-white disabled:opacity-50"
              >
                <Crosshair className="h-4 w-4" />
              </button>

              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Message SafeRoute AI..."
                className="max-h-36 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-sm text-[#f3f7ff] placeholder-[#667fab] focus:outline-none"
              />

              <button
                type="submit"
                disabled={!input.trim() || isThinking}
                aria-label="Send message"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1558c9] text-[#f3f7ff] shadow-[0_0_18px_rgba(21,88,201,0.4)] transition-all hover:bg-[#1e66e0] disabled:cursor-not-allowed disabled:bg-[#1558c9]/30 disabled:shadow-none"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>

            <p className="text-center text-[11px] text-[#667fab]">
              SafeRoute AI uses OpenStreetMap &amp; OSRM data. Missing mapped
              facilities do not prove danger, and results do not guarantee
              personal safety.
            </p>
          </div>
        </footer>
      </div>

      <LiveNavigationOverlay
        navState={navState}
        activeMapState={activeMapState}
        activeRoute={activeRoute}
        userPosition={userPosition}
        progress={progress}
        travelledMeters={travelledMeters}
        startedAt={startedAt}
        endedAt={endedAt}
        deviationWarning={deviationWarning}
        recalculationNotice={recalculationNotice}
        navError={navError}
        isOnline={isOnline}
        voiceEnabled={voiceEnabled}
        voiceSupported={voiceSupported}
        onToggleVoice={toggleVoice}
        onEndNavigation={endNavigation}
        onOpenSOS={() => setSosOpen(true)}
      />

      <EmergencySOSModal
        open={sosOpen}
        onClose={() => setSosOpen(false)}
        userPosition={userPosition}
        startLocation={(activeMapState || latestMapState)?.startLocation}
        corridorFacilities={
          (activeMapState || latestMapState)?.corridorFacilities || []
        }
      />
    </div>
  );
}
