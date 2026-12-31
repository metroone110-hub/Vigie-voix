'use client';

import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { AppTab } from '@/lib/types';

interface TopHeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onTestVoice: () => void;
  isSpeaking: boolean;
  muted: boolean;
  onToggleMute: () => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: 'cameras', label: 'Caméras' },
  { id: 'monitor', label: 'Analyser' },
  { id: 'journal', label: 'Journal' },
  { id: 'people', label: 'Proches' },
  { id: 'guide', label: 'Guide' },
];

export default function TopHeader({
  activeTab,
  onSelectTab,
  onTestVoice,
  isSpeaking,
  muted,
  onToggleMute,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-30 h-14 md:h-16 bg-white/95 backdrop-blur-md border-b border-[#E5E7EB]">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('cameras')}
          className="text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C81] rounded-md"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Vigie Voix
        </button>

        {/* Zone 2: Clean single-line text navigation (desktop) */}
        <nav
          aria-label="Navigation principale"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C81] rounded-sm ${
                  active
                    ? 'text-[#0F4C81]'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[17px] h-0.5 bg-[#0F4C81]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onTestVoice}
            className="hidden md:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-[#0F4C81] hover:bg-[#0C3D68] active:scale-[0.98] rounded-lg transition-all whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F4C81]"
          >
            {isSpeaking ? 'Arrêter la voix' : 'Tester la voix'}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Réactiver les annonces vocales' : 'Couper les annonces vocales'}
            className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#111827] hover:bg-[#F3F4F6] active:bg-[#E5E7EB] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C81]"
          >
            {muted ? (
              <VolumeX className="w-5 h-5 text-[#6B7280]" strokeWidth={1.8} />
            ) : (
              <Volume2 className="w-5 h-5 text-[#0F4C81]" strokeWidth={1.8} />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
