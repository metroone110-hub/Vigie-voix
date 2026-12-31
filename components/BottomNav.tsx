'use client';

import React from 'react';
import { Camera, Clock, Users } from 'lucide-react';
import type { AppTab } from '@/lib/types';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  alertCount?: number;
}

const ITEMS: Array<{
  id: AppTab;
  label: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'cameras', label: 'Caméras', Icon: Camera },
  { id: 'history', label: 'Historique', Icon: Clock },
  { id: 'people', label: 'Proches', Icon: Users },
];

export default function BottomNav({
  activeTab,
  onSelectTab,
  alertCount = 0,
}: BottomNavProps) {
  return (
    <nav
      aria-label="Navigation principale"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-white border-t border-[#E5E7EB]"
    >
      <div className="grid grid-cols-3 h-full bg-white">
        {ITEMS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[44px] bg-white focus:outline-none focus-visible:bg-[#F3F4F6] ${
                active ? 'text-[#0B3B66]' : 'text-[#6B7280]'
              }`}
            >
              <span className="relative flex items-center justify-center">
                <Icon
                  className="w-[22px] h-[22px]"
                  strokeWidth={active ? 2.2 : 1.75}
                  aria-hidden="true"
                />
                {id === 'history' && alertCount > 0 && (
                  <span
                    aria-label={`${alertCount} alerte${alertCount > 1 ? 's' : ''}`}
                    className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full bg-[#B91C1C] text-white text-[10px] font-semibold leading-none tabular-nums"
                  >
                    {alertCount > 9 ? '9+' : alertCount}
                  </span>
                )}
              </span>
              <span
                className={`text-[11px] leading-none mt-1 whitespace-nowrap ${
                  active ? 'font-semibold' : 'font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
