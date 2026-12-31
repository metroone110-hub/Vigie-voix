'use client';

import React, { useMemo } from 'react';
import {
  formatPersonLabel,
  formatTimeShort,
  groupVisitsByDay,
} from '@/lib/relay';
import type { VisitEvent } from '@/lib/types';
import CameraImage from './CameraImage';

interface HistoryViewProps {
  visits: VisitEvent[];
  onReplayVoice: (phrase: string, urgency: VisitEvent['riskLevel']) => void;
  onClearHistory: () => void;
}

export default function HistoryView({
  visits,
  onReplayVoice,
  onClearHistory,
}: HistoryViewProps) {
  const groups = useMemo(() => groupVisitsByDay(visits), [visits]);

  return (
    <section className="w-full max-w-4xl mx-auto px-4 pt-5 pb-24 md:pb-12">
      <div className="flex items-center justify-between gap-3 mb-5">
        <h1 className="text-[28px] font-bold tracking-tight text-[#111111] leading-tight">
          Historique
        </h1>
        {visits.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="h-9 px-3 rounded-lg text-[14px] font-medium text-[#0B3B66] hover:bg-[#F3F4F6]"
          >
            Effacer
          </button>
        )}
      </div>

      {groups.length === 0 ? (
        <div className="py-20 flex flex-col items-center justify-center text-center">
          <p className="text-[17px] font-medium text-[#111111]">
            Aucun passage
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <div key={group.label}>
              <h2 className="text-[13px] font-semibold text-[#6B7280] uppercase tracking-wide mb-2">
                {group.label}
              </h2>
              <ul className="divide-y divide-[#E5E7EB] border-t border-b border-[#E5E7EB]">
                {group.items.map((visit) => {
                  const nameLabel = formatPersonLabel(
                    visit.personName,
                    visit.matchType,
                    visit.riskLevel
                  );
                  const isAlert = visit.riskLevel === 'critique';
                  const time = formatTimeShort(visit.timestamp);

                  return (
                    <li key={visit.id}>
                      <button
                        type="button"
                        onClick={() =>
                          onReplayVoice(visit.voicePhrase, visit.riskLevel)
                        }
                        className="w-full flex items-center gap-3.5 py-3 text-left hover:bg-[#F9FAFB] focus:outline-none focus-visible:bg-[#F3F4F6]"
                      >
                        <div className="w-24 aspect-video rounded-lg overflow-hidden bg-[#F3F4F6] shrink-0">
                          <CameraImage src={visit.imageUrl} alt={nameLabel} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span
                              className={`text-[15px] font-semibold truncate ${
                                isAlert ? 'text-[#B91C1C]' : 'text-[#111111]'
                              }`}
                            >
                              {nameLabel}
                            </span>
                            <span className="text-[14px] text-[#4B5563] tabular-nums shrink-0">
                              {time}
                            </span>
                          </div>
                          <p className="text-[13px] text-[#6B7280] truncate mt-0.5">
                            {visit.cameraName}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
