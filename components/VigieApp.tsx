'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  loadCameras,
  loadPeople,
  loadVisits,
  loadVoiceEnabled,
  saveCameras,
  savePeople,
  saveVisits,
  saveVoiceEnabled,
} from '@/lib/storage';
import { formatPersonLabel } from '@/lib/relay';
import type {
  AppTab,
  CameraConfig,
  CameraStatus,
  KnownPerson,
  RiskLevel,
  VisitEvent,
} from '@/lib/types';
import AddCameraModal from './AddCameraModal';
import BottomNav from './BottomNav';
import CamerasView from './CamerasView';
import HistoryView from './HistoryView';
import LiveCameraView from './LiveCameraView';
import OfflineBanner from './OfflineBanner';
import PeopleView from './PeopleView';
import PWAInstallButton from './PWAInstallButton';

const DESKTOP_TABS: Array<{ id: AppTab; label: string }> = [
  { id: 'cameras', label: 'Caméras' },
  { id: 'history', label: 'Historique' },
  { id: 'people', label: 'Proches' },
];

export default function VigieApp() {
  const [activeTab, setActiveTab] = useState<AppTab>('cameras');
  const [selectedCameraId, setSelectedCameraId] = useState<string | null>(null);
  const [cameras, setCameras] = useState<CameraConfig[]>([]);
  const [visits, setVisits] = useState<VisitEvent[]>([]);
  const [people, setPeople] = useState<KnownPerson[]>([]);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [hydrated, setHydrated] = useState(false);

  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [editingCamera, setEditingCamera] = useState<CameraConfig | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Register PWA service worker + hydrate clean v2 local storage
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setCameras(loadCameras());
      setVisits(loadVisits());
      setPeople(loadPeople());
      setVoiceEnabled(loadVoiceEnabled());
      setHydrated(true);
    });

    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (hydrated) saveCameras(cameras);
  }, [cameras, hydrated]);

  useEffect(() => {
    if (hydrated) saveVisits(visits);
  }, [visits, hydrated]);

  useEffect(() => {
    if (hydrated) savePeople(people);
  }, [people, hydrated]);

  useEffect(() => {
    if (hydrated) saveVoiceEnabled(voiceEnabled);
  }, [voiceEnabled, hydrated]);

  const speakPhrase = useCallback(async (phrase: string, urgency: RiskLevel) => {
    const clean = phrase.trim();
    if (!clean) return;

    // Cancel any ongoing playback
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    try {
      const res = await fetch('/api/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, voice: 'Kore', urgency }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
        };
        if (data.audioBase64) {
          const audio = new Audio(
            `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`
          );
          audioRef.current = audio;
          await audio.play();
          return;
        }
      }
    } catch {
      // Fall back to browser French speech synthesis
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = 'fr-FR';
      window.speechSynthesis.speak(utterance);
    }
  }, []);

  const handleSaveCamera = useCallback((cam: CameraConfig) => {
    setCameras((prev) => {
      const exists = prev.some((c) => c.id === cam.id);
      if (exists) {
        return prev.map((c) => (c.id === cam.id ? cam : c));
      }
      return [cam, ...prev];
    });
  }, []);

  const handleDeleteCamera = useCallback((cameraId: string) => {
    setCameras((prev) => prev.filter((c) => c.id !== cameraId));
    setSelectedCameraId((curr) => (curr === cameraId ? null : curr));
  }, []);

  const handleUpdateStatus = useCallback(
    (cameraId: string, status: CameraStatus, snapshot?: string) => {
      setCameras((prev) =>
        prev.map((cam) =>
          cam.id === cameraId
            ? {
                ...cam,
                status,
                lastSnapshotUrl: snapshot ?? cam.lastSnapshotUrl,
              }
            : cam
        )
      );
    },
    []
  );

  const handleNewVisit = useCallback((visit: VisitEvent) => {
    setVisits((prev) => [visit, ...prev].slice(0, 60));
    const label = formatPersonLabel(
      visit.personName,
      visit.matchType,
      visit.riskLevel
    );
    setCameras((prev) =>
      prev.map((cam) =>
        cam.id === visit.cameraId
          ? {
              ...cam,
              lastVisitAt: visit.timestamp,
              lastPersonLabel: label,
              lastSnapshotUrl: visit.imageUrl,
            }
          : cam
      )
    );
  }, []);

  const handleAddPerson = useCallback((person: KnownPerson) => {
    setPeople((prev) => [person, ...prev]);
  }, []);

  const handleDeletePerson = useCallback((id: string) => {
    setPeople((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const handleSelectTab = useCallback((tab: AppTab) => {
    setActiveTab(tab);
    setSelectedCameraId(null);
  }, []);

  const selectedCamera = selectedCameraId
    ? cameras.find((c) => c.id === selectedCameraId) ?? null
    : null;

  const alertCount = cameras.filter((c) => c.status === 'alert').length;

  return (
    <div className="min-h-screen bg-white text-[#111111] flex flex-col">
      <OfflineBanner />

      {/* Clean desktop top bar (hidden on mobile where BottomNav handles navigation) */}
      <header className="hidden md:block w-full border-b border-[#E5E7EB] bg-white sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => handleSelectTab('cameras')}
            className="text-[18px] font-bold tracking-tight text-[#111111] whitespace-nowrap shrink-0"
          >
            Vigie Voix
          </button>

          <nav aria-label="Navigation principale" className="flex items-center gap-6">
            {DESKTOP_TABS.map(({ id, label }) => {
              const active = !selectedCamera && activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`h-14 text-[15px] whitespace-nowrap border-b-2 transition-colors ${
                    active
                      ? 'border-[#0B3B66] text-[#0B3B66] font-semibold'
                      : 'border-transparent text-[#4B5563] font-medium hover:text-[#111111]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
          </div>
        </div>
      </header>

      <main className="flex-1 w-full bg-white">
        {selectedCamera ? (
          <LiveCameraView
            camera={selectedCamera}
            visits={visits}
            people={people}
            voiceEnabled={voiceEnabled}
            onToggleVoice={() => setVoiceEnabled((v) => !v)}
            onBack={() => setSelectedCameraId(null)}
            onEditCamera={() => {
              setEditingCamera(selectedCamera);
              setCameraModalOpen(true);
            }}
            onUpdateStatus={handleUpdateStatus}
            onNewVisit={handleNewVisit}
            onReplayVoice={(phrase, urgency) => void speakPhrase(phrase, urgency)}
          />
        ) : activeTab === 'cameras' ? (
          <CamerasView
            cameras={cameras}
            visits={visits}
            onOpenCamera={(cameraId) => setSelectedCameraId(cameraId)}
            onAddCamera={() => {
              setEditingCamera(null);
              setCameraModalOpen(true);
            }}
          />
        ) : activeTab === 'history' ? (
          <HistoryView
            visits={visits}
            onReplayVoice={(phrase, urgency) => void speakPhrase(phrase, urgency)}
            onClearHistory={() => setVisits([])}
          />
        ) : (
          <PeopleView
            people={people}
            onAddPerson={handleAddPerson}
            onDeletePerson={handleDeletePerson}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        alertCount={alertCount}
      />

      <AddCameraModal
        isOpen={cameraModalOpen}
        editingCamera={editingCamera}
        onClose={() => {
          setCameraModalOpen(false);
          setEditingCamera(null);
        }}
        onSave={handleSaveCamera}
        onDelete={handleDeleteCamera}
      />
    </div>
  );
}
