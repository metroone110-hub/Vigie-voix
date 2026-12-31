'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  AnalysisResult,
  AppTab,
  CameraZone,
  KnownPerson,
  RiskLevel,
  SecurityAlert,
  VoiceSettings,
} from '@/lib/types';
import { buildVoiceScript, sortAlertsNewestFirst } from '@/lib/security-logic';
import {
  DEFAULT_ALERTS,
  DEFAULT_CAMERAS,
  DEFAULT_KNOWN_PEOPLE,
  DEFAULT_VOICE_SETTINGS,
  SAMPLE_SCENES,
} from '@/lib/seed-data';
import {
  loadAlerts,
  loadCameras,
  loadKnownPeople,
  loadVoiceSettings,
  saveAlerts,
  saveCameras,
  saveKnownPeople,
  saveVoiceSettings,
} from '@/lib/storage';
import TopHeader from './TopHeader';
import BottomNav from './BottomNav';
import CameraGridView from './CameraGridView';
import CameraMonitor from './CameraMonitor';
import AlertJournal from './AlertJournal';
import KnownPeople from './KnownPeople';
import PhoneSetupGuide from './PhoneSetupGuide';

export default function VigieApp() {
  const [activeTab, setActiveTab] = useState<AppTab>('cameras');
  const [hydrated, setHydrated] = useState(false);

  const [cameras, setCameras] = useState<CameraZone[]>(DEFAULT_CAMERAS);
  const [selectedCameraId, setSelectedCameraId] = useState<string>(
    DEFAULT_CAMERAS[1]?.id ?? DEFAULT_CAMERAS[0].id
  );
  // Security: camera passwords and bridge token stay in React memory only (never localStorage)
  const [sessionPasswords, setSessionPasswords] = useState<Record<string, string>>({});
  const [bridgeConfigured, setBridgeConfigured] = useState(false);
  const [bridgeToken, setBridgeToken] = useState('');
  const [bridgeSyncActive, setBridgeSyncActive] = useState(false);
  const seenBridgeIdsRef = useRef<Set<string>>(new Set());

  const [people, setPeople] = useState<KnownPerson[]>(DEFAULT_KNOWN_PEOPLE);
  const [alerts, setAlerts] = useState<SecurityAlert[]>(DEFAULT_ALERTS);
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(
    DEFAULT_VOICE_SETTINGS
  );

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Hydrate persisted state cleanly after mount to avoid SSR hydration mismatch
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const loadedCameras = loadCameras();
      const loadedPeople = loadKnownPeople();
      const loadedAlerts = sortAlertsNewestFirst(loadAlerts());
      const loadedVoice = loadVoiceSettings();

      setCameras(loadedCameras);
      const preferredCamId =
        loadedAlerts[0]?.cameraId &&
        loadedCameras.some((c) => c.id === loadedAlerts[0].cameraId)
          ? loadedAlerts[0].cameraId
          : loadedCameras[0]?.id ?? DEFAULT_CAMERAS[0].id;
      setSelectedCameraId(preferredCamId);
      setPeople(loadedPeople);
      setAlerts(loadedAlerts);
      setVoiceSettings(loadedVoice);
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveCameras(cameras);
  }, [cameras, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveKnownPeople(people);
  }, [people, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveAlerts(alerts);
  }, [alerts, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveVoiceSettings(voiceSettings);
  }, [voiceSettings, hydrated]);

  const showToast = useCallback((message: string) => {
    setToastText(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastText(null);
    }, 3400);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speakWithBrowser = useCallback(
    (text: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        showToast('Lecture vocale non disponible sur ce navigateur.');
        setIsSpeaking(false);
        return;
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'fr-FR';
      utterance.rate = 1.02;

      const voices = window.speechSynthesis.getVoices();
      const frenchVoice = voices.find((v) =>
        v.lang.toLowerCase().startsWith('fr')
      );
      if (frenchVoice) {
        utterance.voice = frenchVoice;
      }

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    },
    [showToast]
  );

  const speakText = useCallback(
    async (text: string, urgency: RiskLevel = 'normal') => {
      if (!text.trim()) return;
      stopSpeaking();

      if (voiceSettings.engine === 'browser') {
        speakWithBrowser(text);
        return;
      }

      setIsSpeaking(true);
      try {
        const res = await fetch('/api/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            voice: voiceSettings.voiceName,
            urgency,
          }),
        });

        if (!res.ok) {
          // Graceful fallback to instant phone speech synthesis if TTS API fails
          speakWithBrowser(text);
          return;
        }

        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
        };

        if (!data.audioBase64) {
          speakWithBrowser(text);
          return;
        }

        const audio = new Audio(
          `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`
        );
        audioRef.current = audio;

        audio.onended = () => {
          setIsSpeaking(false);
          audioRef.current = null;
        };
        audio.onerror = () => {
          audioRef.current = null;
          speakWithBrowser(text);
        };

        await audio.play();
      } catch {
        speakWithBrowser(text);
      }
    },
    [voiceSettings.engine, voiceSettings.voiceName, stopSpeaking, speakWithBrowser]
  );

  const handleTestVoice = useCallback(() => {
    if (isSpeaking) {
      stopSpeaking();
      return;
    }
    void speakText(
      'Vigie Voix est prêt. Je vous préviendrai à voix haute dès qu’une personne ou un mouvement suspect apparaît.',
      'normal'
    );
  }, [isSpeaking, stopSpeaking, speakText]);

  const handleAnalyzeFrame = useCallback(
    async (params: {
      imageDataUrl: string;
      cameraId: string;
      sourceLabel: string;
    }) => {
      const camera =
        cameras.find((c) => c.id === params.cameraId) ?? cameras[0];
      if (!camera) return;

      setIsAnalyzing(true);
      setErrorMessage(null);

      try {
        const res = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageDataUrl: params.imageDataUrl,
            cameraName: camera.name,
            customPrompt: camera.customPrompt,
            knownPeople: people.map((p) => ({
              name: p.name,
              role: p.role,
              visualNotes: p.visualNotes,
              photoDataUrl: p.photoDataUrl,
            })),
          }),
        });

        const payload = (await res.json()) as {
          analysis?: AnalysisResult;
          error?: string;
        };

        if (!res.ok || !payload.analysis) {
          throw new Error(
            payload.error || 'L’analyse IA a échoué. Vérifiez la connexion.'
          );
        }

        const analysis = payload.analysis;
        const script = buildVoiceScript(camera.name, analysis);

        const newAlert: SecurityAlert = {
          ...analysis,
          voiceMessage: script,
          id: `alert-${Date.now()}`,
          cameraId: camera.id,
          cameraName: camera.name,
          imageUrl: params.imageDataUrl,
          timestamp: new Date().toISOString(),
          sourceLabel: params.sourceLabel,
          reviewed: false,
        };

        setAlerts((prev) => [newAlert, ...prev].slice(0, 40));

      const shouldSpeak =
          voiceSettings.autoSpeak &&
          !voiceSettings.muted &&
          (!voiceSettings.onlyAlertOnRisk ||
            analysis.riskLevel !== 'normal' ||
            analysis.matchType === 'unknown') &&
          (!camera.voiceOnPersonOnly ||
            analysis.personDetected ||
            analysis.riskLevel !== 'normal');

        if (shouldSpeak) {
          void speakText(script, analysis.riskLevel);
        } else {
          showToast(`Analyse ajoutée pour ${camera.name}.`);
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Erreur inattendue pendant l’analyse.';
        setErrorMessage(message);
      } finally {
        setIsAnalyzing(false);
      }
    },
    [
      cameras,
      people,
      voiceSettings.autoSpeak,
      voiceSettings.muted,
      voiceSettings.onlyAlertOnRisk,
      speakText,
      showToast,
    ]
  );

  // Check once whether the server has VIGIE_BRIDGE_TOKEN configured (never leaks data)
  useEffect(() => {
    let cancelled = false;
    fetch('/api/bridge/events')
      .then((res) => {
        if (cancelled) return;
        if (res.status === 401) {
          setBridgeConfigured(true);
          return;
        }
        return res.json().then((data: { configured?: boolean }) => {
          if (!cancelled && data.configured) {
            setBridgeConfigured(true);
          }
        });
      })
      .catch(() => {
        // Ignore transient offline error silently
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const syncBridgeEvents = useCallback(
    async (silent = false) => {
      if (!bridgeConfigured || !bridgeToken.trim()) {
        if (!silent) {
          showToast('Saisissez votre jeton du relais pour synchroniser.');
        }
        return;
      }

      try {
        const res = await fetch('/api/bridge/events', {
          headers: { 'x-vigie-token': bridgeToken.trim() },
        });
        if (res.status === 401) {
          setBridgeSyncActive(false);
          if (!silent) showToast('Jeton du relais refusé.');
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as { events?: SecurityAlert[] };
        const incoming = Array.isArray(data.events) ? data.events : [];
        const fresh = incoming.filter(
          (evt) => !seenBridgeIdsRef.current.has(evt.id)
        );
        if (fresh.length === 0) {
          if (!silent) showToast('Aucune nouvelle alerte reçue.');
          return;
        }
        for (const evt of fresh) {
          seenBridgeIdsRef.current.add(evt.id);
        }
        setAlerts((prev) =>
          sortAlertsNewestFirst([...fresh, ...prev]).slice(0, 40)
        );
        const newest = fresh[0];
        if (newest && voiceSettings.autoSpeak && !voiceSettings.muted) {
          void speakText(newest.voiceMessage, newest.riskLevel);
        } else if (!silent) {
          showToast(`${fresh.length} alerte(s) reçue(s) automatiquement.`);
        }
      } catch {
        if (!silent) showToast('Impossible de joindre le relais.');
      }
    },
    [
      bridgeConfigured,
      bridgeToken,
      voiceSettings.autoSpeak,
      voiceSettings.muted,
      speakText,
      showToast,
    ]
  );

  useEffect(() => {
    if (!bridgeSyncActive || !bridgeConfigured || !bridgeToken.trim()) return;
    const id = window.setInterval(() => {
      void syncBridgeEvents(true);
    }, 8000);
    return () => window.clearInterval(id);
  }, [bridgeSyncActive, bridgeConfigured, bridgeToken, syncBridgeEvents]);

  const handleUpdateVoiceSettings = useCallback((patch: Partial<VoiceSettings>) => {
    setVoiceSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleAddPerson = useCallback(
    (person: Omit<KnownPerson, 'id' | 'createdAt'>) => {
      const next: KnownPerson = {
        ...person,
        id: `person-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      setPeople((prev) => [next, ...prev]);
      showToast(`${person.name} ajouté au répertoire.`);
    },
    [showToast]
  );

  const handleDeletePerson = useCallback(
    (id: string) => {
      setPeople((prev) => prev.filter((p) => p.id !== id));
      showToast('Personne retirée du répertoire.');
    },
    [showToast]
  );

  const handleSaveCamera = useCallback(
    (camera: CameraZone, sessionPassword: string) => {
      setCameras((prev) => {
        const exists = prev.some((c) => c.id === camera.id);
        return exists
          ? prev.map((c) => (c.id === camera.id ? camera : c))
          : [...prev, camera];
      });
      setSessionPasswords((prev) => {
        const next = { ...prev };
        if (sessionPassword) next[camera.id] = sessionPassword;
        else delete next[camera.id];
        return next;
      });
      setSelectedCameraId(camera.id);
      showToast(`Caméra « ${camera.name} » enregistrée.`);
    },
    [showToast]
  );

  const handleToggleArmed = useCallback((cameraId: string) => {
    setCameras((prev) =>
      prev.map((cam) =>
        cam.id === cameraId
          ? { ...cam, armed: cam.armed === false ? true : false }
          : cam
      )
    );
  }, []);

  const handleAddCamera = useCallback(
    (camera: Omit<CameraZone, 'id'>) => {
      const next: CameraZone = {
        ...camera,
        id: `cam-${Date.now()}`,
        connectionType: 'phone',
        armed: true,
        schedule: 'always',
        sensitivity: 'normal',
      };
      setCameras((prev) => [...prev, next]);
      setSelectedCameraId(next.id);
      showToast(`Caméra « ${camera.name} » ajoutée.`);
    },
    [showToast]
  );

  const handleDeleteCamera = useCallback(
    (id: string) => {
      setCameras((prev) => {
        const updated = prev.filter((c) => c.id !== id);
        if (selectedCameraId === id && updated[0]) {
          setSelectedCameraId(updated[0].id);
        }
        return updated;
      });
      setSessionPasswords((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      showToast('Caméra supprimée.');
    },
    [selectedCameraId, showToast]
  );

  const handleToggleReviewed = useCallback((id: string) => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, reviewed: !a.reviewed } : a))
    );
  }, []);

  const handleDeleteAlert = useCallback(
    (id: string) => {
      setAlerts((prev) => prev.filter((a) => a.id !== id));
      showToast('Entrée supprimée du journal.');
    },
    [showToast]
  );

  const latestAlert = alerts[0] ?? null;

  const { suspectCount, unreviewedCount } = useMemo(() => {
    let suspect = 0;
    let unreviewed = 0;
    for (const a of alerts) {
      if (a.riskLevel === 'attention' || a.riskLevel === 'critique') {
        suspect += 1;
      }
      if (!a.reviewed && a.riskLevel !== 'normal') {
        unreviewed += 1;
      }
    }
    return { suspectCount: suspect, unreviewedCount: unreviewed };
  }, [alerts]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F6F8]">
      <TopHeader
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setErrorMessage(null);
          setActiveTab(tab);
        }}
        onTestVoice={handleTestVoice}
        isSpeaking={isSpeaking}
        muted={voiceSettings.muted}
        onToggleMute={() =>
          handleUpdateVoiceSettings({ muted: !voiceSettings.muted })
        }
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-6 pb-24 md:pb-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'cameras' && (
              <CameraGridView
                cameras={cameras}
                alerts={alerts}
                sessionPasswords={sessionPasswords}
                bridgeConfigured={bridgeConfigured}
                bridgeSyncActive={bridgeSyncActive}
                bridgeToken={bridgeToken}
                onChangeBridgeToken={setBridgeToken}
                onToggleBridgeSync={() => {
                  if (!bridgeToken.trim()) {
                    showToast('Saisissez d’abord votre jeton du relais.');
                    return;
                  }
                  setBridgeSyncActive((prev) => !prev);
                }}
                onSyncBridgeNow={() => void syncBridgeEvents(false)}
                onOpenCamera={(cameraId) => {
                  setSelectedCameraId(cameraId);
                  setActiveTab('monitor');
                }}
                onSaveCamera={handleSaveCamera}
                onToggleArmed={handleToggleArmed}
                onDeleteCamera={handleDeleteCamera}
                onOpenGuide={() => setActiveTab('guide')}
              />
            )}

            {activeTab === 'monitor' && (
              <CameraMonitor
                cameras={cameras}
                selectedCameraId={selectedCameraId}
                onSelectCamera={setSelectedCameraId}
                samples={SAMPLE_SCENES}
                latestAlert={latestAlert}
                totalAlerts={alerts.length}
                suspectAlerts={suspectCount}
                knownPeopleCount={people.length}
                voiceSettings={voiceSettings}
                onUpdateVoiceSettings={handleUpdateVoiceSettings}
                isAnalyzing={isAnalyzing}
                isSpeaking={isSpeaking}
                errorMessage={errorMessage}
                onClearError={() => setErrorMessage(null)}
                onAnalyzeFrame={handleAnalyzeFrame}
                onSpeakText={speakText}
                onStopSpeaking={stopSpeaking}
                onOpenGuide={() => setActiveTab('guide')}
                onOpenCameras={() => setActiveTab('cameras')}
                sessionPasswords={sessionPasswords}
              />
            )}

            {activeTab === 'journal' && (
              <AlertJournal
                alerts={alerts}
                isSpeaking={isSpeaking}
                onSpeakAlert={(alert) => {
                  if (isSpeaking) {
                    stopSpeaking();
                  } else {
                    void speakText(alert.voiceMessage, alert.riskLevel);
                  }
                }}
                onToggleReviewed={handleToggleReviewed}
                onDeleteAlert={handleDeleteAlert}
              />
            )}

            {activeTab === 'people' && (
              <KnownPeople
                people={people}
                onAddPerson={handleAddPerson}
                onDeletePerson={handleDeletePerson}
              />
            )}

            {activeTab === 'guide' && (
              <PhoneSetupGuide
                cameras={cameras}
                onAddCamera={handleAddCamera}
                onDeleteCamera={handleDeleteCamera}
                onGoToMonitor={() => setActiveTab('monitor')}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="hidden md:block border-t border-[#E5E7EB] bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-5 flex items-center justify-between text-xs text-[#6B7280]">
          <span>Vigie Voix — Assistant vocal pour caméras Hik-Connect</span>
          <span>Données locales conservées sur votre appareil</span>
        </div>
      </footer>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setErrorMessage(null);
          setActiveTab(tab);
        }}
        unreviewedCount={unreviewedCount}
      />

      {/* Non-blocking accessible toast notification */}
      <AnimatePresence>
        {toastText && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18 }}
            className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#111827] text-white text-sm font-medium shadow-lg whitespace-nowrap max-w-[92vw] truncate"
          >
            {toastText}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
