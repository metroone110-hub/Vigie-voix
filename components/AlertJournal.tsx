'use client';

import React, { useMemo, useState } from 'react';
import { Check, Search, Trash2, Volume2 } from 'lucide-react';
import type { AlertFilter, SecurityAlert } from '@/lib/types';
import {
  countAlertsByCategory,
  filterAlerts,
  formatFrenchDateLabel,
  getMatchLabel,
} from '@/lib/security-logic';
import CameraImage from './CameraImage';
import RiskLabel from './RiskLabel';

interface AlertJournalProps {
  alerts: SecurityAlert[];
  isSpeaking: boolean;
  onSpeakAlert: (alert: SecurityAlert) => void;
  onToggleReviewed: (id: string) => void;
  onDeleteAlert: (id: string) => void;
}

const FILTER_OPTIONS: Array<{ id: AlertFilter; label: string }> = [
  { id: 'all', label: 'Tout' },
  { id: 'suspect', label: 'Suspect' },
  { id: 'unknown', label: 'Inconnu' },
  { id: 'known', label: 'Connu' },
];

export default function AlertJournal({
  alerts,
  isSpeaking,
  onSpeakAlert,
  onToggleReviewed,
  onDeleteAlert,
}: AlertJournalProps) {
  const [filter, setFilter] = useState<AlertFilter>('all');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => countAlertsByCategory(alerts), [alerts]);
  const visibleAlerts = useMemo(
    () => filterAlerts(alerts, filter, query),
    [alerts, filter, query]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
            Journal des passages
          </h1>
          <p className="mt-1 text-sm text-[#4B5563] tabular-nums">
            {counts.total} analyses · {counts.suspect} à vérifier · {counts.known} proches reconnus
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search
            className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="journal-search" className="sr-only">
            Rechercher dans le journal
          </label>
          <input
            id="journal-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Chercher une caméra ou un indice"
            className="w-full h-11 pl-10 pr-3.5 text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F4C81] focus:border-[#0F4C81]"
          />
        </div>
      </div>

      {/* Interactive segmented filter */}
      <div
        role="tablist"
        aria-label="Filtrer les alertes"
        className="inline-flex items-center gap-1 p-1 bg-[#E8ECF1] rounded-xl w-full sm:w-auto overflow-x-auto"
      >
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id;
          const count =
            opt.id === 'all'
              ? counts.total
              : opt.id === 'suspect'
                ? counts.suspect
                : opt.id === 'unknown'
                  ? counts.unknown
                  : counts.known;

          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(opt.id)}
              className={`flex-1 sm:flex-initial min-h-[38px] px-3.5 text-xs sm:text-sm font-medium rounded-lg transition-all whitespace-nowrap shrink-0 tabular-nums ${
                active
                  ? 'bg-white text-[#111827] shadow-sm'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {opt.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Alert list */}
      {visibleAlerts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5E7EB] px-6 py-12 text-center space-y-2">
          <p className="text-sm font-semibold text-[#111827]">
            Aucun passage ne correspond à ce filtre
          </p>
          <p className="text-xs text-[#6B7280]">
            Modifiez votre recherche ou revenez à la vue Analyser pour ajouter une capture.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#E5E7EB] bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden">
          {visibleAlerts.map((alert) => (
            <li
              key={alert.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:items-center"
            >
              <div className="w-full sm:w-44 aspect-video rounded-xl overflow-hidden bg-[#0E1116] shrink-0">
                <CameraImage
                  src={alert.imageUrl}
                  alt={`Capture ${alert.cameraName}`}
                />
              </div>

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <RiskLabel level={alert.riskLevel} size="sm" />
                  <span className="text-xs text-[#6B7280] tabular-nums">
                    {alert.cameraName} · {formatFrenchDateLabel(alert.timestamp)}
                    {alert.reviewed ? ' · Vérifié' : ''}
                  </span>
                </div>

                <h2 className="text-base font-bold text-[#111827] leading-snug">
                  {getMatchLabel(alert.matchType, alert.matchedPersonName)}
                </h2>

                <p className="text-sm text-[#374151] leading-relaxed">
                  {alert.summary}
                </p>

                {alert.suspiciousSigns.length > 0 && (
                  <p className="text-xs text-[#6B7280]">
                    Indices : {alert.suspiciousSigns.join(' · ')}
                  </p>
                )}
              </div>

              <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0 pt-1 sm:pt-0">
                <button
                  type="button"
                  onClick={() => onSpeakAlert(alert)}
                  aria-label={`Écouter l’annonce pour ${alert.cameraName}`}
                  className="flex-1 sm:flex-initial min-h-[40px] px-3.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#0F4C81] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap"
                >
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSpeaking ? 'Stop / Lire' : 'Écouter'}</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onToggleReviewed(alert.id)}
                    aria-label={
                      alert.reviewed
                        ? `Marquer ${alert.cameraName} comme non vérifié`
                        : `Marquer ${alert.cameraName} comme vérifié`
                    }
                    className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border transition-colors ${
                      alert.reviewed
                        ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                        : 'border-[#E5E7EB] text-[#4B5563] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteAlert(alert.id)}
                    aria-label={`Supprimer l’alerte de ${alert.cameraName}`}
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] text-[#6B7280] hover:text-[#B91C1C] hover:border-[#FECACA] hover:bg-[#FEF2F2] transition-colors"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
