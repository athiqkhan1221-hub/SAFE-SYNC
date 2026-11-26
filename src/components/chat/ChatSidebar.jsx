import React from 'react';
import {
  MessageSquare,
  PanelLeftClose,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Logo } from '../common/Logo.jsx';

export function ChatSidebar({
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onDelete,
  backendStatus,
  mobileOpen,
  onCloseMobile,
}) {
  const sidebarBody = (
    <aside className="flex h-full w-72 flex-col border-r border-[#1558c9]/25 bg-[#030407]">
      {/* Brand + New Chat */}
      <div className="flex items-center justify-between border-b border-[#1558c9]/20 px-4 py-3.5">
        <Logo compact onClick={onNewChat} />
        <span className="font-headline text-sm font-bold tracking-wider text-[#f3f7ff]">
          SafeRoute <span className="text-[#7aa8f5]">AI</span>
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="rounded-lg p-1.5 text-[#9eb5de] hover:bg-[#1558c9]/15 hover:text-white lg:hidden"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      <div className="p-3">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex w-full items-center gap-2.5 rounded-xl border border-[#1558c9]/45 bg-[#070b14] px-3.5 py-2.5 text-sm font-medium text-[#f3f7ff] transition-all hover:border-[#1558c9] hover:bg-[#1558c9]/20"
        >
          <Plus className="h-4 w-4 text-[#7aa8f5]" />
          <span>New chat</span>
        </button>
      </div>

      {/* Conversation History */}
      <div className="flex-1 overflow-y-auto px-3 pb-4">
        <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#667fab]">
          Conversations
        </p>
        <div className="space-y-1">
          {conversations.map((conv) => {
            const isActive = conv.id === activeId;
            return (
              <div
                key={conv.id}
                className={`group flex items-center gap-2 rounded-xl px-2.5 py-2 transition-colors ${
                  isActive
                    ? 'border border-[#1558c9]/50 bg-[#1558c9]/18 text-[#f3f7ff]'
                    : 'border border-transparent text-[#9eb5de] hover:bg-[#070b14] hover:text-[#f3f7ff]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelect(conv.id);
                    onCloseMobile();
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#7aa8f5]" />
                  <span className="truncate text-xs font-medium">
                    {conv.title}
                  </span>
                </button>

                {conversations.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDelete(conv.id)}
                    aria-label={`Delete ${conv.title}`}
                    className="rounded-md p-1 text-[#667fab] opacity-0 transition-opacity hover:bg-[#1558c9]/20 hover:text-[#f3f7ff] group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Backend / Agent Status Footer */}
      <div className="border-t border-[#1558c9]/20 p-3">
        <div className="rounded-xl border border-[#1558c9]/25 bg-[#070b14] p-2.5 text-[11px] text-[#9eb5de]">
          <div className="flex items-center gap-2 font-medium text-[#c8dcff]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#7aa8f5]" />
            <span className="truncate">
              {!backendStatus.checked
                ? 'Connecting agent...'
                : !backendStatus.reachable
                  ? 'Backend offline (:8000)'
                  : backendStatus.llmConfigured || backendStatus.geminiConfigured
                    ? `Groq (${backendStatus.model})`
                    : 'Set GROQ_API_KEY'}
            </span>
          </div>
          <p className="mt-1 text-[10px] text-[#667fab]">
            OSRM + OpenStreetMap Overpass Evidence
          </p>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <div className="hidden h-full shrink-0 lg:block">{sidebarBody}</div>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-[#030407]/80 backdrop-blur-sm"
          />
          <div className="relative z-10 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  );
}
