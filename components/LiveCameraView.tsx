'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  buildGo2RtcUrls,
  formatPersonLabel,
  formatTimeShort,
  isPrivateLanUrl,
} from '@/lib/relay';
import type {
  CameraConfig,
  CameraStatus,
  KnownPerson,
  RelayCheckResponse,
  VisitEvent,
} from '@/lib/types';
import CameraImage from './CameraImage';

interface LiveCameraViewProps {
  camera: CameraConfig;
  visits: VisitEvent[];
  people: KnownPerson[];
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  onBack: () => void;
  onEditCamera: () => void;
  onUpdateStatus: (cameraId: string, status: CameraStatus, snapshot?: string) => void;
  onNewVisit: (visit: VisitEvent) => void;
  onReplayVoice: (phrase: string, urgency: VisitEvent['riskLevel']) => void;
}

type PlayerMode = 'hls' | 'snapshot' | 'error';

export default function LiveCameraView({
  camera,
  visits,
  people,
  voiceEnabled,
  onToggleVoice,
  onBack,
  onEditCamera,
  onUpdateStatus,
  onNewVisit,
  onReplayVoice,
}: LiveCameraViewProps) {
  const urls = useMemo(
    () => buildGo2RtcUrls(camera.relayUrl, camera.streamName),
    [camera.relayUrl, camera.streamName]
  );

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [mode, setMode] = useState<PlayerMode>('snapshot');
  const [frameTick, setFrameTick] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [lastAnnouncement, setLastAnnouncement] = useState<{
    phrase: string;
    urgency: VisitEvent['riskLevel'];
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const isLocalRelay = Boolean(urls && isPrivateLanUrl(urls.baseUrl));

  const diagnoseRelay = useCallback(async () => {
    if (!urls) {
      setErrorMsg('Relais éteint');
      setMode('error');
      onUpdateStatus(camera.id, 'offline');
      return;
    }

    // Never send private LAN IPs (192.168.x.x) to the cloud server
    if (isPrivateLanUrl(urls.baseUrl)) {
      setErrorMsg('Relais éteint');
      setMode('error');
      onUpdateStatus(camera.id, 'offline');
      return;
    }

    try {
      const res = await fetch('/api/relay/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          relayUrl: urls.baseUrl,
          streamName: camera.streamName,
        }),
      });
      const data = (await res.json()) as RelayCheckResponse;
      if (data.ok) {
        setErrorMsg(null);
        setMode('snapshot');
        onUpdateStatus(camera.id, 'ok', data.snapshotDataUrl);
      } else {
        setErrorMsg(data.errorMessage || 'Relais éteint');
        setMode('error');
        onUpdateStatus(camera.id, 'offline');
      }
    } catch {
      setErrorMsg('Relais éteint');
      setMode('error');
      onUpdateStatus(camera.id, 'offline');
    }
  }, [urls, camera.id, camera.streamName, onUpdateStatus]);

  // Detect native HLS support (iPhone / Safari)
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (!urls) {
        setErrorMsg('Relais éteint');
        setMode('error');
        return;
      }
      const probe = document.createElement('video');
      const supportsHls =
        probe.canPlayType('application/vnd.apple.mpegurl') !== '';
      setErrorMsg(null);
      setMode(supportsHls ? 'hls' : 'snapshot');
    });
    return () => {
      active = false;
    };
  }, [urls]);

  // Snapshot refresh loop when not using native HLS
  useEffect(() => {
    if (mode !== 'snapshot' || !urls) return;
    const timer = window.setInterval(() => {
      setFrameTick((t) => t + 1);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [mode, urls]);

  const snapshotSrc = urls
    ? `${urls.snapshotUrl}${urls.snapshotUrl.includes('?') ? '&' : '?'}t=${frameTick}`
    : '';

  const todayVisits = useMemo(() => {
    const now = new Date();
    return visits
      .filter((v) => {
        if (v.cameraId !== camera.id) return false;
        const d = new Date(v.timestamp);
        return (
          d.getFullYear() === now.getFullYear() &&
          d.getMonth() === now.getMonth() &&
          d.getDate() === now.getDate()
        );
      })
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
  }, [visits, camera.id]);

  async function captureFrameDataUrl(): Promise<string | null> {
    // 1. Try local canvas capture from video or image element
    try {
      const sourceEl =
        mode === 'hls' && videoRef.current && videoRef.current.videoWidth > 0
          ? videoRef.current
          : imgRef.current && imgRef.current.naturalWidth > 0
            ? imgRef.current
            : null;
      if (sourceEl) {
        const w =
          sourceEl instanceof HTMLVideoElement
            ? sourceEl.videoWidth
            : sourceEl.naturalWidth;
        const h =
          sourceEl instanceof HTMLVideoElement
            ? sourceEl.videoHeight
            : sourceEl.naturalHeight;
        const scale = Math.min(1, 960 / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(sourceEl, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL('image/jpeg', 0.8);
        }
      }
    } catch {
      // Cross-origin tainted canvas falls back to relay snapshot route
    }

    // 2. Fallback: fetch clean snapshot via server relay check
    if (!urls) return null;
    const res = await fetch('/api/relay/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        relayUrl: urls.baseUrl,
        streamName: camera.streamName,
      }),
    });
    const data = (await res.json()) as RelayCheckResponse;
    if (data.ok && data.snapshotDataUrl) {
      return data.snapshotDataUrl;
    }
    setActionError(data.errorMessage || 'Relais éteint');
    return null;
  }

  async function handleAnalyzePhoto() {
    if (analyzing) return;
    setAnalyzing(true);
    setActionError(null);

    try {
      const imageDataUrl = await captureFrameDataUrl();
      if (!imageDataUrl) {
        setAnalyzing(false);
        return;
      }

      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl,
          cameraName: camera.name,
          knownPeople: people.map((p) => ({
            name: p.name,
            photoDataUrl: p.photoDataUrl,
          })),
        }),
      });

      const payload = (await res.json()) as {
        error?: string;
        analysis?: {
          personDetected: boolean;
          matchType: VisitEvent['matchType'];
          personName: string | null;
          riskLevel: VisitEvent['riskLevel'];
          voicePhrase: string;
        };
      };

      if (!res.ok || !payload.analysis) {
        setActionError(payload.error || 'Analyse impossible');
        setAnalyzing(false);
        return;
      }

      const { analysis } = payload;
      const visit: VisitEvent = {
        id: `visit_${Date.now()}`,
        cameraId: camera.id,
        cameraName: camera.name,
        imageUrl: imageDataUrl,
        timestamp: new Date().toISOString(),
        personName: analysis.personName,
        matchType: analysis.matchType,
        riskLevel: analysis.riskLevel,
        voicePhrase: analysis.voicePhrase,
      };

      onNewVisit(visit);
      onUpdateStatus(
        camera.id,
        analysis.riskLevel === 'critique' ? 'alert' : 'ok',
        imageDataUrl
      );
      setLastAnnouncement({
        phrase: analysis.voicePhrase,
        urgency: analysis.riskLevel,
      });

      if (voiceEnabled) {
        onReplayVoice(analysis.voicePhrase, analysis.riskLevel);
      }
    } catch {
      setActionError('Analyse impossible');
    } finally {
      setAnalyzing(false);
    }
  }

  const problemLabel =
    camera.status === 'alert'
      ? 'Alerte'
      : mode === 'error' || camera.status === 'offline'
        ? 'Hors ligne'
        : null;

  return (
    <section className="w-full max-w-4xl mx-auto px-4 pt-4 pb-24 md:pb-12">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour"
            className="w-10 h-10 -ml-2 flex items-center justify-center rounded-lg text-[#111111] hover:bg-[#F3F4F6] shrink-0"
          >
            <ArrowLeft className="w-5 h-5" strokeWidth={2} />
          </button>
          <h1 className="text-[22px] font-bold text-[#111111] truncate">
            {camera.name}
          </h1>
        </div>
        {problemLabel && (
          <span className="text-[13px] font-semibold text-[#B91C1C] shrink-0">
            {problemLabel}
          </span>
        )}
      </div>

      {/* Live Video Player */}
      <div className="w-full aspect-video rounded-lg overflow-hidden bg-[#111111] flex items-center justify-center">
        {mode === 'hls' && urls && (
          <video
            ref={videoRef}
            src={urls.hlsUrl}
            playsInline
            autoPlay
            muted={!voiceEnabled}
            controls={false}
            onLoadedData={() => {
              setErrorMsg(null);
              onUpdateStatus(camera.id, 'ok');
            }}
            onError={() => {
              setMode('snapshot');
              void diagnoseRelay();
            }}
            className="w-full h-full object-cover"
          />
        )}

        {mode === 'snapshot' && urls && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={imgRef}
            src={snapshotSrc}
            alt={camera.name}
            crossOrigin="anonymous"
            referrerPolicy="no-referrer"
            onLoad={() => {
              if (errorMsg) setErrorMsg(null);
            }}
            onError={() => {
              void diagnoseRelay();
            }}
            className="w-full h-full object-cover"
          />
        )}

        {mode === 'error' && (
          <div className="w-full h-full bg-[#F3F4F6] flex flex-col items-center justify-center gap-3 px-4 text-center">
            <span className="text-[16px] font-semibold text-[#B91C1C]">
              {errorMsg ?? 'Relais éteint'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void diagnoseRelay()}
                className="h-10 px-4 rounded-lg bg-[#0B3B66] text-white text-[14px] font-medium"
              >
                Réessayer
              </button>
              {isLocalRelay && urls && (
                <a
                  href={urls.streamHtmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center h-10 px-4 rounded-lg border border-[#0B3B66] bg-white text-[#0B3B66] text-[14px] font-medium"
                >
                  Ouvrir le relais
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3 Main Actions */}
      <div className="grid grid-cols-3 gap-2.5 mt-4">
        <button
          type="button"
          onClick={onToggleVoice}
          className={`h-11 rounded-lg border flex items-center justify-center gap-2 text-[14px] font-medium ${
            voiceEnabled
              ? 'border-[#0B3B66] text-[#0B3B66] bg-white'
              : 'border-[#D1D5DB] text-[#6B7280] bg-white'
          }`}
        >
          {voiceEnabled ? (
            <Volume2 className="w-4 h-4 shrink-0" strokeWidth={2} />
          ) : (
            <VolumeX className="w-4 h-4 shrink-0" strokeWidth={2} />
          )}
          <span>{voiceEnabled ? 'Son' : 'Muet'}</span>
        </button>

        <button
          type="button"
          disabled={analyzing}
          onClick={() => void handleAnalyzePhoto()}
          className="h-11 rounded-lg bg-[#0B3B66] text-white flex items-center justify-center gap-2 text-[14px] font-medium disabled:opacity-50"
        >
          <Camera className="w-4 h-4 shrink-0" strokeWidth={2} />
          <span>{analyzing ? 'Analyse…' : 'Photo'}</span>
        </button>

        <button
          type="button"
          onClick={onEditCamera}
          className="h-11 rounded-lg border border-[#D1D5DB] bg-white text-[#111111] flex items-center justify-center gap-2 text-[14px] font-medium"
        >
          <Settings className="w-4 h-4 shrink-0" strokeWidth={1.9} />
          <span>Réglages</span>
        </button>
      </div>

      {actionError && (
        <p role="alert" className="mt-3 text-[14px] font-medium text-[#B91C1C]">
          {actionError}
        </p>
      )}

      {lastAnnouncement && (
        <div className="mt-4 flex items-center justify-between gap-3 py-3 border-t border-b border-[#E5E7EB]">
          <p
            className={`text-[15px] font-medium ${
              lastAnnouncement.urgency === 'critique'
                ? 'text-[#B91C1C]'
                : 'text-[#111111]'
            }`}
          >
            {lastAnnouncement.phrase}
          </p>
          <button
            type="button"
            onClick={() =>
              onReplayVoice(lastAnnouncement.phrase, lastAnnouncement.urgency)
            }
            className="h-9 px-3 rounded-lg bg-[#F3F4F6] text-[#0B3B66] text-[13px] font-medium shrink-0"
          >
            Réécouter
          </button>
        </div>
      )}

      {/* Today's Visits */}
      <div className="mt-7">
        <h2 className="text-[13px] font-semibold text-[#6B7280] uppercase tracking-wide mb-2">
          Aujourd&apos;hui
        </h2>

        {todayVisits.length === 0 ? (
          <p className="py-6 text-[15px] text-[#6B7280]">Aucun passage</p>
        ) : (
          <ul className="divide-y divide-[#E5E7EB] border-t border-b border-[#E5E7EB]">
            {todayVisits.map((visit) => {
              const nameLabel = formatPersonLabel(
                visit.personName,
                visit.matchType,
                visit.riskLevel
              );
              const isAlert = visit.riskLevel === 'critique';
              return (
                <li key={visit.id}>
                  <button
                    type="button"
                    onClick={() =>
                      onReplayVoice(visit.voicePhrase, visit.riskLevel)
                    }
                    className="w-full flex items-center gap-3.5 py-3 text-left hover:bg-[#F9FAFB]"
                  >
                    <div className="w-20 aspect-video rounded-lg overflow-hidden bg-[#F3F4F6] shrink-0">
                      <CameraImage src={visit.imageUrl} alt={nameLabel} />
                    </div>
                    <div className="flex-1 min-w-0 flex items-baseline justify-between gap-2">
                      <span
                        className={`text-[15px] font-semibold truncate ${
                          isAlert ? 'text-[#B91C1C]' : 'text-[#111111]'
                        }`}
                      >
                        {nameLabel}
                      </span>
                      <span className="text-[14px] text-[#4B5563] tabular-nums shrink-0">
                        {formatTimeShort(visit.timestamp)}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
