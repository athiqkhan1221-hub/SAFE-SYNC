import React, { useState } from 'react';
import { Bot, Menu, X } from 'lucide-react';
import { Logo } from './Logo.jsx';

export function Navbar({ activePage, onNavigate }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (page) => {
    setMobileOpen(false);
    onNavigate(page);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-[#1558c9]/25 bg-[#030407]/88 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <Logo onClick={() => handleLink('agent')} />

        <nav className="hidden items-center gap-6 md:flex" aria-label="Main navigation">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className={`font-body text-sm transition-colors ${
              activePage === 'landing'
                ? 'font-semibold text-[#f3f7ff]'
                : 'text-[#9eb5de] hover:text-[#f3f7ff]'
            }`}
          >
            Product Overview
          </button>

          <button
            type="button"
            onClick={() => onNavigate('agent')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all duration-200 ${
              activePage === 'agent'
                ? 'border border-[#1558c9] bg-[#1558c9]/25 text-[#f3f7ff] shadow-[0_0_22px_rgba(21,88,201,0.3)]'
                : 'bg-[#1558c9] text-[#f3f7ff] shadow-[0_0_20px_rgba(21,88,201,0.4)] hover:bg-[#1f67e0]'
            }`}
          >
            <Bot className="h-4 w-4 text-[#7aa8f5]" />
            <span>AI Safety Agent</span>
          </button>
        </nav>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="inline-flex items-center justify-center rounded-lg border border-[#1558c9]/35 bg-[#070b14] p-2 text-[#c8dcff] transition-colors hover:border-[#1558c9] md:hidden"
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#1558c9]/20 bg-[#030407]/95 px-4 py-4 md:hidden">
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => handleLink('agent')}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1558c9] px-4 py-2.5 text-sm font-medium text-[#f3f7ff]"
            >
              <Bot className="h-4 w-4" />
              <span>AI Safety Agent</span>
            </button>
            <button
              type="button"
              onClick={() => handleLink('landing')}
              className="rounded-lg px-3 py-2 text-left text-sm text-[#9eb5de] hover:bg-[#1558c9]/15 hover:text-[#f3f7ff]"
            >
              Product Overview
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
