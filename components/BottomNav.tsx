'use client';

import React from 'react';
import { History, LayoutGrid, ShieldCheck, Users } from 'lucide-react';
import type { AppTab } from '@/lib/types';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  unreviewedCount: number;
}

const ITEMS: Array<{
  id: AppTab;
  label: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'cameras', label: 'Caméras', Icon: LayoutGrid },
  { id: 'monitor', label: 'Analyser', Icon: ShieldCheck },
  { id: 'journal', label: 'Journal', Icon: History },
  { id: 'people', label: 'Proches', Icon: Users },
];

export default function BottomNav({
  activeTab,
  onSelectTab,
  unreviewedCount,
}: BottomNavProps) {
  return (
    <nav
      aria-label="Navigation mobile"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-white/95 backdrop-blur-md border-t border-[#E5E7EB]"
    >
      <div className="grid grid-cols-4 h-full">
        {ITEMS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[44px] transition-colors focus:outline-none focus-visible:bg-[#F3F4F6] ${
                active ? 'text-[#0F4C81]' : 'text-[#6B7280]'
              }`}
            >
              <span className="relative flex items-center justify-center">
                <Icon className="w-[21px] h-[21px]" strokeWidth={active ? 2.2 : 1.75} />
                {id === 'journal' && unreviewedCount > 0 && (
                  <span
                    aria-label={`${unreviewedCount} alertes à vérifier`}
                    className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full bg-[#B91C1C] text-white text-[10px] font-semibold leading-none tabular-nums"
                  >
                    {unreviewedCount > 9 ? '9+' : unreviewedCount}
                  </span>
                )}
              </span>
              <span className={`text-[11px] leading-none mt-1 whitespace-nowrap ${active ? 'font-semibold' : 'font-medium'}`}>
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
