'use client';

import React from 'react';
import { Plus } from 'lucide-react';
import { buildGo2RtcUrls, formatVisitLine } from '@/lib/relay';
import type { CameraConfig, VisitEvent } from '@/lib/types';
import CameraImage from './CameraImage';
import PWAInstallButton from './PWAInstallButton';

interface CamerasViewProps {
  cameras: CameraConfig[];
  visits: VisitEvent[];
  onOpenCamera: (cameraId: string) => void;
  onAddCamera: () => void;
}

export default function CamerasView({
  cameras,
  visits,
  onOpenCamera,
  onAddCamera,
}: CamerasViewProps) {
  return (
    <section className="w-full max-w-4xl mx-auto px-4 pt-5 pb-24 md:pb-12">
      <div className="flex items-center justify-between gap-3 mb-5">
        <h1 className="text-[28px] font-bold tracking-tight text-[#111111] leading-tight">
          Caméras
        </h1>
        <div className="flex items-center gap-2 shrink-0">
          <div className="md:hidden">
            <PWAInstallButton />
          </div>
          <button
            type="button"
            onClick={onAddCamera}
            aria-label="Ajouter une caméra"
            className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#0B3B66] text-white shrink-0"
          >
            <Plus className="w-5 h-5" strokeWidth={2.2} />
          </button>
        </div>
      </div>

      {cameras.length === 0 ? (
        <div className="py-20 flex flex-col items-center justify-center text-center">
          <p className="text-[17px] font-medium text-[#111111] mb-5">
            Aucune caméra
          </p>
          <button
            type="button"
            onClick={onAddCamera}
            className="h-11 px-5 rounded-lg bg-[#0B3B66] text-white text-[15px] font-medium"
          >
            Ajouter une caméra
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {cameras.map((cam) => {
            const latestVisit = visits.find((v) => v.cameraId === cam.id);
            const visitLine = latestVisit
              ? formatVisitLine({
                  personName: latestVisit.personName,
                  matchType: latestVisit.matchType,
                  timestamp: latestVisit.timestamp,
                })
              : cam.lastVisitAt && cam.lastPersonLabel
                ? formatVisitLine({
                    personName: cam.lastPersonLabel,
                    matchType:
                      cam.lastPersonLabel === 'Inconnu' ? 'unknown' : 'known',
                    timestamp: cam.lastVisitAt,
                  })
                : '';

            const urls = buildGo2RtcUrls(cam.relayUrl, cam.streamName);
            const previewSrc =
              cam.lastSnapshotUrl || latestVisit?.imageUrl || urls?.snapshotUrl || '';

            const problemLabel =
              cam.status === 'alert'
                ? 'Alerte'
                : cam.status === 'offline'
                  ? 'Hors ligne'
                  : null;

            return (
              <article key={cam.id} className="w-full">
                <button
                  type="button"
                  onClick={() => onOpenCamera(cam.id)}
                  className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3B66] rounded-lg"
                >
                  <div className="w-full aspect-video rounded-lg overflow-hidden bg-[#F3F4F6]">
                    <CameraImage src={previewSrc} alt={cam.name} />
                  </div>
                  <div className="flex items-baseline justify-between gap-3 pt-2.5">
                    <div className="min-w-0">
                      <h2 className="text-[16px] font-semibold text-[#111111] truncate">
                        {cam.name}
                      </h2>
                      {visitLine && (
                        <p className="text-[14px] text-[#4B5563] tabular-nums truncate mt-0.5">
                          {visitLine}
                        </p>
                      )}
                    </div>
                    {problemLabel && (
                      <span className="text-[13px] font-semibold text-[#B91C1C] shrink-0">
                        {problemLabel}
                      </span>
                    )}
                  </div>
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
