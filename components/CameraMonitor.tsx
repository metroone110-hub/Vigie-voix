'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ImagePlus,
  Loader2,
  MonitorUp,
  Play,
  Square,
  Upload,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import type {
  CameraZone,
  GeminiVoiceName,
  SampleScene,
  SecurityAlert,
  SourceMode,
  VoiceEngineMode,
  VoiceSettings,
} from '@/lib/types';
import {
  computeMotionScore,
  formatFrenchTime,
  getMatchLabel,
  shouldTriggerAutoAnalysis,
} from '@/lib/security-logic';
import {
  buildCameraUrls,
  isMixedContentBlocked,
} from '@/lib/camera-url';
import { compressImageFileToDataUrl, imageUrlToDataUrl } from '@/lib/storage';
import CameraImage from './CameraImage';
import RiskLabel from './RiskLabel';

interface CameraMonitorProps {
  cameras: CameraZone[];
  selectedCameraId: string;
  onSelectCamera: (id: string) => void;
  samples: SampleScene[];
  latestAlert: SecurityAlert | null;
  totalAlerts: number;
  suspectAlerts: number;
  knownPeopleCount: number;
  voiceSettings: VoiceSettings;
  onUpdateVoiceSettings: (patch: Partial<VoiceSettings>) => void;
  isAnalyzing: boolean;
  isSpeaking: boolean;
  errorMessage: string | null;
  onClearError: () => void;
  onAnalyzeFrame: (params: {
    imageDataUrl: string;
    cameraId: string;
    sourceLabel: string;
  }) => Promise<void>;
  onSpeakText: (text: string, urgency: SecurityAlert['riskLevel']) => Promise<void>;
  onStopSpeaking: () => void;
  onOpenGuide: () => void;
  onOpenCameras: () => void;
  sessionPasswords: Record<string, string>;
}

const SOURCE_TABS: Array<{ id: SourceMode; label: string }> = [
  { id: 'import', label: 'Importer' },
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'camera', label: 'Caméra' },
  { id: 'screen', label: 'Écran' },
  { id: 'samples', label: 'Exemples' },
];

const VOICE_OPTIONS: Array<{ id: GeminiVoiceName; label: string }> = [
  { id: 'Kore', label: 'Kore (Claire)' },
  { id: 'Charon', label: 'Charon (Posée)' },
  { id: 'Puck', label: 'Puck (Vive)' },
  { id: 'Fenrir', label: 'Fenrir (Grave)' },
  { id: 'Zephyr', label: 'Zephyr (Douce)' },
];

export default function CameraMonitor({
  cameras,
  selectedCameraId,
  onSelectCamera,
  samples,
  latestAlert,
  totalAlerts,
  suspectAlerts,
  knownPeopleCount,
  voiceSettings,
  onUpdateVoiceSettings,
  isAnalyzing,
  isSpeaking,
  errorMessage,
  onClearError,
  onAnalyzeFrame,
  onSpeakText,
  onStopSpeaking,
  onOpenGuide,
  onOpenCameras,
  sessionPasswords,
}: CameraMonitorProps) {
  const [sourceMode, setSourceMode] = useState<SourceMode>('samples');
  const [selectedSampleId, setSelectedSampleId] = useState<string>(
    samples[1]?.id ?? samples[0]?.id ?? ''
  );
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [uploadedLabel, setUploadedLabel] = useState<string>('');
  const [wifiPreview, setWifiPreview] = useState<string | null>(null);
  const [wifiLoading, setWifiLoading] = useState(false);
  const [streamActive, setStreamActive] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [autoWatch, setAutoWatch] = useState(false);
  const [motionScore, setMotionScore] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const prevFrameRef = useRef<Uint8ClampedArray | null>(null);
  const lastAutoRunRef = useRef<number>(0);
  const isBusyRef = useRef<boolean>(false);

  useEffect(() => {
    isBusyRef.current = isAnalyzing;
  }, [isAnalyzing]);

  const activeSample =
    samples.find((s) => s.id === selectedSampleId) ?? samples[0] ?? null;
  const activeCamera =
    cameras.find((c) => c.id === selectedCameraId) ?? cameras[0] ?? null;

  const stopLiveStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    prevFrameRef.current = null;
    setStreamActive(false);
    setAutoWatch(false);
    setMotionScore(0);
  }, []);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const handleSelectSourceMode = (mode: SourceMode) => {
    if (mode !== 'camera' && mode !== 'screen' && streamActive) {
      stopLiveStream();
    } else if (
      streamActive &&
      ((mode === 'camera' && sourceMode === 'screen') ||
        (mode === 'screen' && sourceMode === 'camera'))
    ) {
      stopLiveStream();
    }
    setStreamError(null);
    onClearError();
    setSourceMode(mode);
  };

  const captureVideoFrame = useCallback((): string | null => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) return null;
    const maxSide = 960;
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.8);
  }, []);

  const startPhoneCamera = async () => {
    setStreamError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setStreamError(
        'Votre navigateur ne permet pas d’ouvrir la caméra en direct. Utilisez l’onglet Importer.'
      );
      return;
    }
    try {
      stopLiveStream();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setStreamActive(true);
    } catch {
      setStreamError(
        'Accès caméra refusé ou indisponible. Autorisez la caméra dans les réglages du téléphone ou importez une capture.'
      );
    }
  };

  const startScreenShare = async () => {
    setStreamError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setStreamError(
        'Le partage d’écran n’est pas disponible sur ce navigateur mobile. Prenez une capture dans Hik-Connect puis utilisez l’onglet Importer.'
      );
      return;
    }
    try {
      stopLiveStream();
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        stopLiveStream();
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setStreamActive(true);
    } catch {
      setStreamError(
        'Partage d’écran annulé. Choisissez la fenêtre Hik-Connect pour lancer la veille.'
      );
    }
  };

  // Client-side motion detection & optional automatic analysis when live stream is active
  useEffect(() => {
    if (!streamActive) return;

    const motionCanvas = document.createElement('canvas');
    motionCanvas.width = 96;
    motionCanvas.height = 54;
    const ctx = motionCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;

      ctx.drawImage(video, 0, 0, motionCanvas.width, motionCanvas.height);
      const imageData = ctx.getImageData(
        0,
        0,
        motionCanvas.width,
        motionCanvas.height
      );
      const prev = prevFrameRef.current;
      prevFrameRef.current = new Uint8ClampedArray(imageData.data);

      if (!prev) return;
      const score = computeMotionScore(prev, imageData.data, 22);
      setMotionScore(score);

      if (!autoWatch || !activeCamera) return;
      const shouldRun = shouldTriggerAutoAnalysis({
        motionScore: score,
        thresholdPercent: voiceSettings.motionSensitivity,
        lastRunMs: lastAutoRunRef.current,
        nowMs: Date.now(),
        intervalSeconds: voiceSettings.intervalSeconds,
        isBusy: isBusyRef.current,
      });

      if (shouldRun) {
        const frameDataUrl = captureVideoFrame();
        if (frameDataUrl) {
          lastAutoRunRef.current = Date.now();
          void onAnalyzeFrame({
            imageDataUrl: frameDataUrl,
            cameraId: activeCamera.id,
            sourceLabel:
              sourceMode === 'screen' ? 'Partage Hik-Connect' : 'Caméra sentinelle',
          });
        }
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [
    streamActive,
    autoWatch,
    activeCamera,
    voiceSettings.motionSensitivity,
    voiceSettings.intervalSeconds,
    captureVideoFrame,
    onAnalyzeFrame,
    sourceMode,
  ]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    onClearError();
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 960, 0.8);
      setUploadedPreview(dataUrl);
      setUploadedLabel(file.name);
      setSourceMode('import');
    } catch (err) {
      setStreamError(
        err instanceof Error ? err.message : 'Impossible de charger cette image.'
      );
    }
  };

  const fetchWifiSnapshot = useCallback(async (): Promise<string | null> => {
    if (!activeCamera) return null;
    const urls = buildCameraUrls(activeCamera);
    const targetUrl = urls.customStreamUrl || urls.snapshotUrl;
    if (!targetUrl || urls.error) {
      setStreamError(
        urls.error ||
          'Configurez l’adresse IP de cette caméra dans l’onglet Caméras.'
      );
      return null;
    }

    if (
      typeof window !== 'undefined' &&
      isMixedContentBlocked(window.location.protocol, targetUrl)
    ) {
      setStreamError(
        'Ce site est ouvert en HTTPS : votre navigateur bloque l’image HTTP locale (192.168…). Ouvrez Caméras → Réglages → Relais auto. pour connecter la caméra automatiquement.'
      );
      return null;
    }

    setWifiLoading(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 6000);
    try {
      const headers: Record<string, string> = {};
      const pass = sessionPasswords[activeCamera.id];
      if (activeCamera.username && pass) {
        headers.Authorization = `Basic ${btoa(`${activeCamera.username}:${pass}`)}`;
      }
      const res = await fetch(targetUrl, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      if (!res.ok) {
        setStreamError(
          res.status === 401
            ? 'Mot de passe requis ou authentification Digest Hikvision. Ouvrez Caméras → Réglages.'
            : `La caméra a répondu avec le code ${res.status}.`
        );
        return null;
      }
      const blob = await res.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Lecture image impossible.'));
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(blob);
      });
      setWifiPreview(dataUrl);
      return dataUrl;
    } catch {
      setStreamError(
        'Impossible de lire la caméra sur ce Wi-Fi depuis ce navigateur. Vérifiez votre Wi-Fi ou passez par le relais automatique.'
      );
      return null;
    } finally {
      window.clearTimeout(timeoutId);
      setWifiLoading(false);
    }
  }, [activeCamera, sessionPasswords]);

  const handleAnalyzeClick = async () => {
    if (!activeCamera || isAnalyzing) return;
    onClearError();
    setStreamError(null);

    try {
      if (sourceMode === 'wifi') {
        const snapshot = wifiPreview || (await fetchWifiSnapshot());
        if (!snapshot) return;
        await onAnalyzeFrame({
          imageDataUrl: snapshot,
          cameraId: activeCamera.id,
          sourceLabel: 'Wi-Fi caméra',
        });
        return;
      }

      if (sourceMode === 'import') {
        if (!uploadedPreview) {
          fileInputRef.current?.click();
          return;
        }
        await onAnalyzeFrame({
          imageDataUrl: uploadedPreview,
          cameraId: activeCamera.id,
          sourceLabel: 'Capture Hik-Connect',
        });
        return;
      }

      if (sourceMode === 'camera' || sourceMode === 'screen') {
        if (!streamActive) {
          if (sourceMode === 'camera') await startPhoneCamera();
          else await startScreenShare();
          return;
        }
        const frame = captureVideoFrame();
        if (!frame) {
          setStreamError('Image vidéo pas encore prête. Patientez un instant.');
          return;
        }
        await onAnalyzeFrame({
          imageDataUrl: frame,
          cameraId: activeCamera.id,
          sourceLabel:
            sourceMode === 'screen' ? 'Partage Hik-Connect' : 'Caméra sentinelle',
        });
        return;
      }

      if (activeSample) {
        const dataUrl = await imageUrlToDataUrl(activeSample.imageUrl, 960, 0.82);
        await onAnalyzeFrame({
          imageDataUrl: dataUrl,
          cameraId: activeCamera.id,
          sourceLabel: 'Analyse sur exemple',
        });
      }
    } catch (err) {
      setStreamError(
        err instanceof Error ? err.message : 'Erreur lors de la préparation de l’image.'
      );
    }
  };

  const analyzeButtonText = isAnalyzing
    ? 'Analyse en cours…'
    : wifiLoading
      ? 'Connexion Wi-Fi…'
      : sourceMode === 'wifi' && !wifiPreview
        ? 'Lire la caméra Wi-Fi'
        : sourceMode === 'import' && !uploadedPreview
          ? 'Choisir une capture'
          : (sourceMode === 'camera' || sourceMode === 'screen') && !streamActive
            ? sourceMode === 'camera'
              ? 'Activer la caméra'
              : 'Partager l’écran'
            : 'Analyser et annoncer';

  return (
    <div className="space-y-6">
      {/* Intro heading row */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div className="max-w-2xl">
          <h1
            className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Sachez qui est devant vos caméras, à la voix
          </h1>
          <p className="mt-1.5 text-sm sm:text-[15px] text-[#4B5563] leading-relaxed">
            Importez une capture Hik-Connect ou utilisez la caméra de votre téléphone pour identifier vos proches et repérer les gestes suspects.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenGuide}
          className="self-start md:self-auto text-sm font-medium text-[#0F4C81] hover:text-[#0C3D68] underline underline-offset-4 whitespace-nowrap shrink-0 min-h-[40px] inline-flex items-center"
        >
          Connecter Hik-Connect sur téléphone
        </button>
      </section>

      {/* Main 12-col split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left: Source controls + Camera Viewport + Actions */}
        <div className="lg:col-span-7 space-y-4">
          {/* Source segmented tabs */}
          <div
            role="tablist"
            aria-label="Source de l’image caméra"
            className="grid grid-cols-5 gap-1 p-1 bg-[#E8ECF1] rounded-xl"
          >
            {SOURCE_TABS.map((tab) => {
              const active = sourceMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectSourceMode(tab.id)}
                  className={`min-h-[40px] px-2 text-xs sm:text-sm font-medium rounded-lg transition-all whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C81] ${
                    active
                      ? 'bg-white text-[#111827] shadow-sm'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Dark CCTV Viewport */}
          <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-[#0E1116] border border-[#1F2937]/20">
            {/* Hidden file inputs */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="sr-only"
              aria-label="Importer une capture Hik-Connect"
            />
            <input
              ref={cameraCaptureInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="sr-only"
              aria-label="Prendre une photo avec la caméra du téléphone"
            />

            {sourceMode === 'samples' && activeSample && (
              <>
                <CameraImage
                  src={activeSample.imageUrl}
                  alt={activeSample.title}
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-4 pt-10 pb-3.5 flex items-end justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {activeSample.cameraName}
                    </p>
                    <p className="text-xs text-slate-200 truncate">
                      {activeSample.title}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-200 whitespace-nowrap shrink-0">
                    Exemple
                  </span>
                </div>
              </>
            )}

            {sourceMode === 'wifi' && (
              <>
                {wifiPreview ? (
                  <>
                    <CameraImage
                      src={wifiPreview}
                      alt={`Capture Wi-Fi ${activeCamera?.name ?? ''}`}
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-4 pt-10 pb-3.5 flex items-end justify-between gap-4">
                      <p className="text-sm font-medium text-white truncate">
                        Wi-Fi · {activeCamera?.host || activeCamera?.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => void fetchWifiSnapshot()}
                        className="text-xs font-medium text-white underline underline-offset-4 whitespace-nowrap shrink-0 min-h-[36px] flex items-center"
                      >
                        Rafraîchir
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center gap-4">
                    <Wifi className="w-9 h-9 text-slate-400" strokeWidth={1.5} aria-hidden="true" />
                    <div className="max-w-sm space-y-1">
                      <p className="text-sm sm:text-base font-semibold text-white">
                        Lecture directe via le Wi-Fi de la caméra
                      </p>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        {activeCamera?.host
                          ? `Adresse configurée : ${activeCamera.host} (canal ${activeCamera.channelCode || '101'}). Connectez votre téléphone au Wi-Fi de la caméra.`
                          : 'Renseignez l’adresse IP et le mot de passe de votre caméra dans Mes caméras.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => void fetchWifiSnapshot()}
                        disabled={wifiLoading}
                        className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#111827] bg-white hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
                      >
                        {wifiLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Wifi className="w-4 h-4" aria-hidden="true" />
                        )}
                        Lire l’image Wi-Fi
                      </button>
                      <button
                        type="button"
                        onClick={onOpenCameras}
                        className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white border border-slate-600 hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Régler IP / mot de passe
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {sourceMode === 'import' && (
              <>
                {uploadedPreview ? (
                  <>
                    <CameraImage
                      src={uploadedPreview}
                      alt={uploadedLabel || 'Capture Hik-Connect importée'}
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-4 pt-10 pb-3.5 flex items-end justify-between gap-4">
                      <p className="text-sm font-medium text-white truncate">
                        {uploadedLabel || 'Capture importée'}
                      </p>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-xs font-medium text-white underline underline-offset-4 whitespace-nowrap shrink-0 min-h-[36px] flex items-center"
                      >
                        Changer
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center gap-4">
                    <Upload className="w-9 h-9 text-slate-400" strokeWidth={1.5} aria-hidden="true" />
                    <div className="max-w-sm space-y-1">
                      <p className="text-sm sm:text-base font-semibold text-white">
                        Importez une capture de Hik-Connect
                      </p>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        Faites une capture d’écran dans l’app Hik-Connect ou prenez en photo l’écran de surveillance.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#111827] bg-white hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <ImagePlus className="w-4 h-4" aria-hidden="true" />
                        Galerie / Capture
                      </button>
                      <button
                        type="button"
                        onClick={() => cameraCaptureInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white border border-slate-600 hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Camera className="w-4 h-4" aria-hidden="true" />
                        Photo directe
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {(sourceMode === 'camera' || sourceMode === 'screen') && (
              <>
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${streamActive ? 'block' : 'hidden'}`}
                />
                {!streamActive ? (
                  <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center gap-4">
                    {sourceMode === 'camera' ? (
                      <Camera className="w-9 h-9 text-slate-400" strokeWidth={1.5} aria-hidden="true" />
                    ) : (
                      <MonitorUp className="w-9 h-9 text-slate-400" strokeWidth={1.5} aria-hidden="true" />
                    )}
                    <div className="max-w-sm space-y-1">
                      <p className="text-sm sm:text-base font-semibold text-white">
                        {sourceMode === 'camera'
                          ? 'Mode caméra sentinelle'
                          : 'Surveiller l’écran Hik-Connect'}
                      </p>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        {sourceMode === 'camera'
                          ? 'Utilisez la caméra de ce téléphone pour surveiller une entrée ou filmer un écran Hik-Connect.'
                          : 'Partagez la fenêtre affichant Hik-Connect pour détecter automatiquement les mouvements.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={
                        sourceMode === 'camera' ? startPhoneCamera : startScreenShare
                      }
                      className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-medium text-[#111827] bg-white hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Play className="w-4 h-4" aria-hidden="true" />
                      {sourceMode === 'camera' ? 'Démarrer la caméra' : 'Lancer le partage'}
                    </button>
                  </div>
                ) : (
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-4 pt-10 pb-3.5 flex items-end justify-between gap-4">
                    <div className="flex items-center gap-2 text-xs font-medium text-white">
                      <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" aria-hidden="true" />
                      <span>Direct · {activeCamera?.name}</span>
                      <span className="text-slate-300 font-mono tabular-nums">
                        · Mouv. {motionScore.toFixed(0)}%
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={stopLiveStream}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-white underline underline-offset-4 whitespace-nowrap shrink-0 min-h-[36px]"
                    >
                      <Square className="w-3 h-3" aria-hidden="true" />
                      Arrêter
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Primary action row below viewport */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <label htmlFor="camera-zone-select" className="sr-only">
                Zone de caméra Hik-Connect
              </label>
              <select
                id="camera-zone-select"
                value={selectedCameraId}
                onChange={(e) => onSelectCamera(e.target.value)}
                className="w-full h-11 pl-3.5 pr-10 appearance-none text-sm font-medium text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81] focus:border-[#0F4C81]"
              >
                {cameras.map((cam) => (
                  <option key={cam.id} value={cam.id}>
                    {cam.name} — {cam.hikChannel}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
            </div>

            <button
              type="button"
              onClick={handleAnalyzeClick}
              disabled={isAnalyzing}
              className="h-11 px-5 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0C3D68] disabled:opacity-60 active:scale-[0.99] rounded-xl transition-all whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F4C81]"
            >
              {isAnalyzing ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{analyzeButtonText}</span>
            </button>
          </div>

          {/* Auto-watch controls when live stream is active */}
          {streamActive && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-t border-b border-[#E5E7EB] text-sm">
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-[#111827] font-medium">
                <input
                  type="checkbox"
                  checked={autoWatch}
                  onChange={(e) => setAutoWatch(e.target.checked)}
                  className="w-4 h-4 accent-[#0F4C81] rounded"
                />
                <span>Veille automatique sur mouvement</span>
              </label>

              <div className="flex items-center gap-4 text-xs text-[#4B5563]">
                <label className="inline-flex items-center gap-2">
                  <span>Cadence</span>
                  <select
                    aria-label="Intervalle d’analyse automatique"
                    value={voiceSettings.intervalSeconds}
                    onChange={(e) =>
                      onUpdateVoiceSettings({
                        intervalSeconds: Number(e.target.value),
                      })
                    }
                    className="h-8 px-2 bg-white border border-[#D1D5DB] rounded-lg text-xs text-[#111827] font-mono tabular-nums"
                  >
                    <option value={8}>8 s</option>
                    <option value={12}>12 s</option>
                    <option value={20}>20 s</option>
                    <option value={30}>30 s</option>
                  </select>
                </label>

                <label className="inline-flex items-center gap-2">
                  <span>Seuil</span>
                  <select
                    aria-label="Sensibilité au mouvement"
                    value={voiceSettings.motionSensitivity}
                    onChange={(e) =>
                      onUpdateVoiceSettings({
                        motionSensitivity: Number(e.target.value),
                      })
                    }
                    className="h-8 px-2 bg-white border border-[#D1D5DB] rounded-lg text-xs text-[#111827] font-mono tabular-nums"
                  >
                    <option value={5}>Sensible (5%)</option>
                    <option value={10}>Normal (10%)</option>
                    <option value={18}>Fort (18%)</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {/* Error banner */}
          {(streamError || errorMessage) && (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm text-[#991B1B]"
            >
              {streamError || errorMessage}
            </div>
          )}

          {/* Sample scenes selector strip */}
          {sourceMode === 'samples' && (
            <div className="space-y-2.5 pt-1">
              <p className="text-xs font-medium text-[#6B7280]">
                Scènes d’essai prêtes pour tester l’analyse et la voix IA
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {samples.map((scene) => {
                  const selected = scene.id === activeSample?.id;
                  return (
                    <button
                      key={scene.id}
                      type="button"
                      onClick={() => {
                        setSelectedSampleId(scene.id);
                        onSelectCamera(scene.cameraId);
                      }}
                      className={`group text-left rounded-xl overflow-hidden border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C81] ${
                        selected
                          ? 'border-[#0F4C81] ring-1 ring-[#0F4C81]'
                          : 'border-[#E5E7EB] hover:border-[#9CA3AF]'
                      }`}
                    >
                      <div className="aspect-video w-full overflow-hidden bg-[#111827]">
                        <CameraImage
                          src={scene.imageUrl}
                          alt={scene.title}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        />
                      </div>
                      <div className="px-2.5 py-2 bg-white">
                        <p className="text-xs font-semibold text-[#111827] truncate">
                          {scene.cameraName}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Latest Analysis & Voice Announcement Panel */}
        <aside className="lg:col-span-5 bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4">
          {latestAlert ? (
            <>
              <div className="flex items-start justify-between gap-4 border-b border-[#F3F4F6] pb-3.5">
                <div className="space-y-1 min-w-0">
                  <p className="text-xs text-[#6B7280] tabular-nums truncate">
                    {latestAlert.cameraName} · {formatFrenchTime(latestAlert.timestamp)} · {latestAlert.sourceLabel}
                  </p>
                  <RiskLabel level={latestAlert.riskLevel} />
                </div>
              </div>

              <div className="space-y-2">
                <h2 className="text-lg font-bold text-[#111827] leading-snug">
                  {getMatchLabel(
                    latestAlert.matchType,
                    latestAlert.matchedPersonName
                  )}
                </h2>
                <p className="text-sm text-[#374151] leading-relaxed">
                  {latestAlert.summary}
                </p>
              </div>

              {latestAlert.suspiciousSigns.length > 0 && (
                <div className="space-y-2 pt-1">
                  <h3 className="text-xs font-semibold text-[#6B7280]">
                    Points à surveiller
                  </h3>
                  <ul className="space-y-1.5 text-sm text-[#1F2937]">
                    {latestAlert.suspiciousSigns.map((sign) => (
                      <li key={sign} className="flex items-start gap-2 leading-snug">
                        <span
                          aria-hidden="true"
                          className="mt-2 w-1 h-1 rounded-full bg-[#9CA3AF] shrink-0"
                        />
                        <span>{sign}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Voice Announcement Block */}
              <div className="pt-4 border-t border-[#F3F4F6] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#6B7280]">
                    Annonce vocale
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateVoiceSettings({ muted: !voiceSettings.muted })
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5563] hover:text-[#111827] whitespace-nowrap min-h-[32px]"
                  >
                    {voiceSettings.muted ? (
                      <>
                        <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Son coupé</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5 text-[#0F4C81]" aria-hidden="true" />
                        <span>Son actif</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-sm font-medium text-[#111827] leading-relaxed bg-[#F8FAFC] rounded-xl px-4 py-3">
                  « {latestAlert.voiceMessage} »
                </p>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      isSpeaking
                        ? onStopSpeaking()
                        : void onSpeakText(
                            latestAlert.voiceMessage,
                            latestAlert.riskLevel
                          )
                    }
                    className="flex-1 min-w-[140px] h-10 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#0F4C81] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap"
                  >
                    {isSpeaking ? (
                      <>
                        <Square className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Arrêter</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                        <span>Écouter l’alerte</span>
                      </>
                    )}
                  </button>

                  <label className="inline-flex items-center gap-2 text-xs text-[#4B5563] min-h-[40px] cursor-pointer select-none px-1">
                    <input
                      type="checkbox"
                      checked={voiceSettings.autoSpeak}
                      onChange={(e) =>
                        onUpdateVoiceSettings({ autoSpeak: e.target.checked })
                      }
                      className="w-4 h-4 accent-[#0F4C81]"
                    />
                    <span>Lire auto.</span>
                  </label>
                </div>

                {/* Compact voice engine controls */}
                <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-[#6B7280] block">
                      Type de voix
                    </span>
                    <span className="relative block">
                      <select
                        value={voiceSettings.engine}
                        onChange={(e) =>
                          onUpdateVoiceSettings({
                            engine: e.target.value as VoiceEngineMode,
                          })
                        }
                        className="w-full h-9 pl-2.5 pr-8 appearance-none text-xs font-medium text-[#111827] bg-white border border-[#E5E7EB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                      >
                        <option value="ai">Voix IA naturelle</option>
                        <option value="browser">Voix téléphone rapide</option>
                      </select>
                      <ChevronDown
                        className="w-3.5 h-3.5 text-[#6B7280] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                    </span>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-[#6B7280] block">
                      Timbre vocal
                    </span>
                    <span className="relative block">
                      <select
                        value={voiceSettings.voiceName}
                        onChange={(e) =>
                          onUpdateVoiceSettings({
                            voiceName: e.target.value as GeminiVoiceName,
                          })
                        }
                        disabled={voiceSettings.engine === 'browser'}
                        className="w-full h-9 pl-2.5 pr-8 appearance-none text-xs font-medium text-[#111827] bg-white border border-[#E5E7EB] rounded-lg disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                      >
                        {VOICE_OPTIONS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="w-3.5 h-3.5 text-[#6B7280] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                    </span>
                  </label>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-[#4B5563] cursor-pointer select-none pt-0.5">
                  <input
                    type="checkbox"
                    checked={voiceSettings.onlyAlertOnRisk}
                    onChange={(e) =>
                      onUpdateVoiceSettings({
                        onlyAlertOnRisk: e.target.checked,
                      })
                    }
                    className="w-3.5 h-3.5 accent-[#0F4C81]"
                  />
                  <span>Parler uniquement en cas de risque ou d’inconnu</span>
                </label>
              </div>

              <p className="text-xs text-[#4B5563] pt-3 border-t border-[#F3F4F6] leading-relaxed">
                <span className="font-semibold text-[#111827]">Action conseillée : </span>
                {latestAlert.recommendedAction}
              </p>
            </>
          ) : (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-semibold text-[#111827]">
                Aucune analyse pour le moment
              </p>
              <p className="text-xs text-[#6B7280]">
                Choisissez une image ou activez la caméra puis lancez l’analyse vocale.
              </p>
            </div>
          )}
        </aside>
      </section>

      {/* Full-width hairline summary strip */}
      <section
        aria-label="Résumé de votre surveillance"
        className="grid grid-cols-2 md:grid-cols-4 gap-6 pt-6 border-t border-[#E5E7EB]"
      >
        <div>
          <p className="text-xs text-[#6B7280]">Analyses enregistrées</p>
          <p className="mt-1 text-2xl font-bold text-[#111827] tabular-nums">
            {totalAlerts}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#6B7280]">À vérifier ou critiques</p>
          <p className="mt-1 text-2xl font-bold text-[#B91C1C] tabular-nums">
            {suspectAlerts}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#6B7280]">Proches enregistrés</p>
          <p className="mt-1 text-2xl font-bold text-[#111827] tabular-nums">
            {knownPeopleCount}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#6B7280]">Caméras configurées</p>
          <p className="mt-1 text-2xl font-bold text-[#111827] tabular-nums">
            {cameras.length}
          </p>
        </div>
      </section>
    </div>
  );
}
