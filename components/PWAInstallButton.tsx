'use client';

import React from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';

export default function PWAInstallButton() {
  const { canInstall, showIOSGuide, setShowIOSGuide, triggerInstall } =
    usePWAInstall();

  if (!canInstall) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => void triggerInstall()}
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-[14px] font-medium text-[#0B3B66] bg-[#F3F4F6] hover:bg-[#E5E7EB] transition-colors shrink-0 whitespace-nowrap"
      >
        <Download className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
        <span>Installer</span>
      </button>

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-lg p-5 border border-[#E5E7EB]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h2
                id="ios-install-title"
                className="text-[17px] font-semibold text-[#111111]"
              >
                Installer l&apos;application
              </h2>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setShowIOSGuide(false)}
                className="w-9 h-9 flex items-center justify-center rounded-lg text-[#111111] hover:bg-[#F3F4F6]"
              >
                <X className="w-5 h-5" strokeWidth={1.8} />
              </button>
            </div>
            <ol className="space-y-2.5 text-[15px] text-[#111111] mb-4">
              <li className="flex items-center gap-2">
                <span className="font-semibold text-[#0B3B66]">1.</span>
                <span>Touchez</span>
                <Share
                  className="w-4 h-4 text-[#0B3B66] shrink-0"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>Partager</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="font-semibold text-[#0B3B66]">2.</span>
                <span>Touchez « Sur l&apos;écran d&apos;accueil »</span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full h-11 rounded-lg bg-[#0B3B66] text-white text-[15px] font-medium"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
}
