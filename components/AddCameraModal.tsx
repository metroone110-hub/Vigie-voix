'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Trash2, X } from 'lucide-react';
import {
  buildGo2RtcUrls,
  buildGo2RtcYaml,
  buildHikvisionChannelCode,
  isPrivateLanUrl,
  normalizeRelayBaseUrl,
  slugifyStreamName,
} from '@/lib/relay';
import type {
  CameraConfig,
  RelayCheckResponse,
  StreamQuality,
} from '@/lib/types';

interface AddCameraModalProps {
  isOpen: boolean;
  editingCamera?: CameraConfig | null;
  onClose: () => void;
  onSave: (camera: CameraConfig) => void;
  onDelete?: (cameraId: string) => void;
}

export default function AddCameraModal({
  isOpen,
  editingCamera,
  onClose,
  onSave,
  onDelete,
}: AddCameraModalProps) {
  const isEditing = Boolean(editingCamera);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState('');
  const [quality, setQuality] = useState<StreamQuality>('102');
  const [relayUrl, setRelayUrl] = useState('');
  const [streamName, setStreamName] = useState('');
  const [connectionMode, setConnectionMode] = useState<'local' | 'remote'>('local');
  const [channelNumber, setChannelNumber] = useState<number>(1);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [showHelp, setShowHelp] = useState(false);
  const [copiedYaml, setCopiedYaml] = useState(false);

  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [testSnapshot, setTestSnapshot] = useState<string | null>(null);
  const [testSucceeded, setTestSucceeded] = useState(false);
  const [localMixedBlocked, setLocalMixedBlocked] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setStep(1);
      setName(editingCamera?.name ?? '');
      setQuality(editingCamera?.quality ?? '102');
      setRelayUrl(editingCamera?.relayUrl ?? '');
      setStreamName(editingCamera?.streamName ?? '');
      setConnectionMode(
        editingCamera?.connectionMode ??
          (editingCamera?.relayUrl && isPrivateLanUrl(editingCamera.relayUrl)
            ? 'local'
            : editingCamera?.relayUrl
              ? 'remote'
              : 'local')
      );
      setChannelNumber(editingCamera?.channelNumber ?? 1);
      setVoiceEnabled(editingCamera?.voiceEnabled ?? true);
      setShowHelp(false);
      setCopiedYaml(false);
      setTesting(false);
      setTestError(null);
      setTestSnapshot(editingCamera?.lastSnapshotUrl ?? null);
      setTestSucceeded(false);
      setLocalMixedBlocked(false);
      setConfirmDelete(false);
    });
    return () => {
      active = false;
    };
  }, [isOpen, editingCamera]);

  const effectiveStreamName = useMemo(() => {
    return slugifyStreamName(streamName.trim() || name.trim() || 'camera');
  }, [streamName, name]);

  const yamlSnippet = useMemo(() => {
    return buildGo2RtcYaml(effectiveStreamName, quality, channelNumber);
  }, [effectiveStreamName, quality, channelNumber]);

  const activeChannelCode = useMemo(() => {
    return buildHikvisionChannelCode(channelNumber, quality);
  }, [channelNumber, quality]);

  if (!isOpen) return null;

  const canGoStep2 = name.trim().length > 0;
  const normalizedRelay = normalizeRelayBaseUrl(relayUrl);
  const canGoStep3 = Boolean(normalizedRelay);

  const isLocalTarget =
    connectionMode === 'local' ||
    (normalizedRelay ? isPrivateLanUrl(normalizedRelay) : false);
  const localUrls = normalizedRelay
    ? buildGo2RtcUrls(normalizedRelay, effectiveStreamName)
    : null;

  async function probeLocalRelayImage(snapshotUrl: string): Promise<boolean> {
    return new Promise((resolve) => {
      const img = new window.Image();
      const timer = window.setTimeout(() => {
        img.src = '';
        resolve(false);
      }, 4500);
      img.onload = () => {
        window.clearTimeout(timer);
        resolve(true);
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        resolve(false);
      };
      img.referrerPolicy = 'no-referrer';
      img.src = `${snapshotUrl}${snapshotUrl.includes('?') ? '&' : '?'}t=${Date.now()}`;
    });
  }

  async function runTest() {
    if (!normalizedRelay) {
      setTestError('Relais éteint');
      setTestSucceeded(false);
      setLocalMixedBlocked(false);
      return;
    }

    setTesting(true);
    setTestError(null);
    setTestSucceeded(false);
    setLocalMixedBlocked(false);

    // Local Wi-Fi relay check runs directly from the user's phone browser
    if (isPrivateLanUrl(normalizedRelay) || connectionMode === 'local') {
      const urls = buildGo2RtcUrls(normalizedRelay, effectiveStreamName);
      if (!urls) {
        setTestError('Relais éteint');
        setTesting(false);
        return;
      }

      const pageIsHttps =
        typeof window !== 'undefined' && window.location.protocol === 'https:';
      const relayIsHttp = urls.baseUrl.startsWith('http://');

      const loaded = await probeLocalRelayImage(urls.snapshotUrl);
      if (loaded) {
        setTestSnapshot(urls.snapshotUrl);
        setTestSucceeded(true);
        setTestError(null);
        setLocalMixedBlocked(false);
      } else {
        setTestSnapshot(null);
        setTestSucceeded(false);
        setTestError('Relais éteint');
        setLocalMixedBlocked(pageIsHttps && relayIsHttp);
      }
      setTesting(false);
      return;
    }

    try {
      const res = await fetch('/api/relay/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          relayUrl: normalizedRelay,
          streamName: effectiveStreamName,
        }),
      });
      const data = (await res.json()) as RelayCheckResponse;
      if (data.ok && data.snapshotDataUrl) {
        setTestSnapshot(data.snapshotDataUrl);
        setTestSucceeded(true);
        setTestError(null);
      } else {
        setTestSnapshot(null);
        setTestSucceeded(false);
        setTestError(data.errorMessage || 'Relais éteint');
      }
    } catch {
      setTestSnapshot(null);
      setTestSucceeded(false);
      setTestError('Relais éteint');
    } finally {
      setTesting(false);
    }
  }

  function handleSave() {
    const cleanName = name.trim();
    if (!cleanName || !normalizedRelay) return;

    const camera: CameraConfig = {
      id: editingCamera?.id ?? `cam_${Date.now()}`,
      name: cleanName,
      relayUrl: normalizedRelay,
      streamName: effectiveStreamName,
      quality,
      connectionMode: isLocalTarget ? 'local' : 'remote',
      channelNumber,
      voiceEnabled,
      status: testError ? 'offline' : editingCamera?.status === 'alert' ? 'alert' : 'ok',
      lastSnapshotUrl: testSnapshot ?? editingCamera?.lastSnapshotUrl,
      lastVisitAt: editingCamera?.lastVisitAt,
      lastPersonLabel: editingCamera?.lastPersonLabel,
    };

    onSave(camera);
    onClose();
  }

  async function handleCopyYaml() {
    try {
      await navigator.clipboard.writeText(yamlSnippet);
      setCopiedYaml(true);
      setTimeout(() => setCopiedYaml(false), 1800);
    } catch {
      setCopiedYaml(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-t-lg sm:rounded-lg border border-[#E5E7EB] p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2
            id="camera-modal-title"
            className="text-[18px] font-semibold text-[#111111]"
          >
            {isEditing ? 'Réglages caméra' : 'Ajouter une caméra'}
          </h2>
          <button
            type="button"
            aria-label="Fermer"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-[#111111] hover:bg-[#F3F4F6]"
          >
            <X className="w-5 h-5" strokeWidth={1.8} />
          </button>
        </div>

        {/* 3-step indicator */}
        <div className="grid grid-cols-3 gap-2 mb-5">
          {[
            { num: 1 as const, label: '1. Nom' },
            { num: 2 as const, label: '2. Relais' },
            { num: 3 as const, label: '3. Test' },
          ].map(({ num, label }) => {
            const active = step === num;
            const done = step > num;
            return (
              <button
                key={num}
                type="button"
                onClick={() => {
                  if (num === 1) setStep(1);
                  if (num === 2 && canGoStep2) setStep(2);
                  if (num === 3 && canGoStep2 && canGoStep3) setStep(3);
                }}
                className={`h-9 rounded-lg text-[13px] font-medium border transition-colors ${
                  active
                    ? 'border-[#0B3B66] text-[#0B3B66] bg-white'
                    : done
                      ? 'border-[#E5E7EB] text-[#111111] bg-[#F3F4F6]'
                      : 'border-[#E5E7EB] text-[#6B7280] bg-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <div>
              <label
                htmlFor="cam-name-input"
                className="block text-[14px] font-medium text-[#111111] mb-1.5"
              >
                Nom
              </label>
              <input
                id="cam-name-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Portail"
                autoComplete="off"
                className="w-full h-11 px-3 rounded-lg border border-[#D1D5DB] text-[15px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0B3B66]"
              />
            </div>

            <div>
              <span className="block text-[14px] font-medium text-[#111111] mb-1.5">
                Flux
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setQuality('102')}
                  className={`h-11 rounded-lg border text-[14px] font-medium ${
                    quality === '102'
                      ? 'border-[#0B3B66] bg-[#0B3B66] text-white'
                      : 'border-[#D1D5DB] bg-white text-[#111111]'
                  }`}
                >
                  Léger (102)
                </button>
                <button
                  type="button"
                  onClick={() => setQuality('101')}
                  className={`h-11 rounded-lg border text-[14px] font-medium ${
                    quality === '101'
                      ? 'border-[#0B3B66] bg-[#0B3B66] text-white'
                      : 'border-[#D1D5DB] bg-white text-[#111111]'
                  }`}
                >
                  HD (101)
                </button>
              </div>
            </div>

            {isEditing && (
              <div className="pt-2 border-t border-[#E5E7EB] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[14px] font-medium text-[#111111]">
                    Annonce vocale
                  </span>
                  <button
                    type="button"
                    onClick={() => setVoiceEnabled((prev) => !prev)}
                    className={`h-9 px-3 rounded-lg text-[13px] font-medium border ${
                      voiceEnabled
                        ? 'border-[#0B3B66] bg-[#0B3B66] text-white'
                        : 'border-[#D1D5DB] bg-white text-[#111111]'
                    }`}
                  >
                    {voiceEnabled ? 'Activée' : 'Coupée'}
                  </button>
                </div>

                {onDelete && editingCamera && (
                  <div className="pt-2">
                    {!confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#B91C1C]"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.8} />
                        <span>Supprimer la caméra</span>
                      </button>
                    ) : (
                      <div className="flex items-center justify-between gap-2 pt-2">
                        <span className="text-[13px] text-[#B91C1C] font-medium">
                          Supprimer définitivement ?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            className="h-9 px-3 rounded-lg border border-[#D1D5DB] text-[13px] font-medium text-[#111111]"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDelete(editingCamera.id);
                              onClose();
                            }}
                            className="h-9 px-3 rounded-lg bg-[#B91C1C] text-white text-[13px] font-medium"
                          >
                            Supprimer
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={!canGoStep2}
              onClick={() => setStep(2)}
              className="w-full h-11 rounded-lg bg-[#0B3B66] text-white text-[15px] font-medium disabled:opacity-40"
            >
              Continuer
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConnectionMode('local')}
                className={`h-10 rounded-lg border text-[14px] font-medium ${
                  connectionMode === 'local'
                    ? 'border-[#0B3B66] bg-[#0B3B66] text-white'
                    : 'border-[#D1D5DB] bg-white text-[#111111]'
                }`}
              >
                Wi-Fi local
              </button>
              <button
                type="button"
                onClick={() => setConnectionMode('remote')}
                className={`h-10 rounded-lg border text-[14px] font-medium ${
                  connectionMode === 'remote'
                    ? 'border-[#0B3B66] bg-[#0B3B66] text-white'
                    : 'border-[#D1D5DB] bg-white text-[#111111]'
                }`}
              >
                À distance
              </button>
            </div>

            <div>
              <label
                htmlFor="cam-relay-input"
                className="block text-[14px] font-medium text-[#111111] mb-1.5"
              >
                Adresse du relais
              </label>
              <input
                id="cam-relay-input"
                type="text"
                value={relayUrl}
                onChange={(e) => {
                  const val = e.target.value;
                  setRelayUrl(val);
                  const norm = normalizeRelayBaseUrl(val);
                  if (norm && isPrivateLanUrl(norm)) {
                    setConnectionMode('local');
                  }
                }}
                placeholder={
                  connectionMode === 'local'
                    ? 'http://192.168.1.50:1984'
                    : 'https://relais.mon-domaine.fr'
                }
                autoComplete="off"
                inputMode="url"
                className="w-full h-11 px-3 rounded-lg border border-[#D1D5DB] text-[15px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0B3B66]"
              />
            </div>

            <div>
              <label
                htmlFor="cam-stream-input"
                className="block text-[14px] font-medium text-[#111111] mb-1.5"
              >
                Nom du flux go2rtc
              </label>
              <input
                id="cam-stream-input"
                type="text"
                value={streamName}
                onChange={(e) => setStreamName(e.target.value)}
                placeholder={slugifyStreamName(name || 'portail')}
                autoComplete="off"
                className="w-full h-11 px-3 rounded-lg border border-[#D1D5DB] text-[15px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0B3B66]"
              />
            </div>

            <div className="border-t border-[#E5E7EB] pt-3">
              <button
                type="button"
                onClick={() => setShowHelp((prev) => !prev)}
                className="w-full flex items-center justify-between py-1 text-[14px] font-medium text-[#0B3B66]"
              >
                <span>Aide connexion</span>
                {showHelp ? (
                  <ChevronUp className="w-4 h-4" strokeWidth={2} />
                ) : (
                  <ChevronDown className="w-4 h-4" strokeWidth={2} />
                )}
              </button>

              {showHelp && (
                <div className="mt-2 space-y-2.5 text-[13px] text-[#111111]">
                  <p className="text-[#4B5563]">
                    Le mot de passe de la caméra reste uniquement dans{' '}
                    <code className="font-mono text-[#111111]">go2rtc.yaml</code>{' '}
                    sur votre relais. Jamais ici.
                  </p>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-[#4B5563]">
                      Caméra sur la boîte (canal {activeChannelCode})
                    </span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setChannelNumber(num)}
                          className={`w-7 h-7 rounded-md border text-[12px] font-medium tabular-nums ${
                            channelNumber === num
                              ? 'border-[#0B3B66] bg-[#0B3B66] text-white'
                              : 'border-[#D1D5DB] bg-white text-[#111111]'
                          }`}
                        >
                          {num}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-[#F3F4F6] rounded-lg overflow-hidden">
                    <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#E5E7EB]">
                      <span className="text-[12px] font-medium text-[#4B5563] font-mono">
                        go2rtc.yaml
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyYaml()}
                        className="inline-flex items-center gap-1 h-7 px-2 rounded-md bg-white border border-[#E5E7EB] text-[12px] font-medium text-[#111111]"
                      >
                        {copiedYaml ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#0B3B66]" strokeWidth={2} />
                            <span>Copié</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.8} />
                            <span>Copier</span>
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="p-3 text-[11px] leading-relaxed font-mono text-[#111111] whitespace-pre-wrap break-all">
                      {yamlSnippet}
                    </pre>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="h-11 rounded-lg border border-[#D1D5DB] bg-white text-[#111111] text-[15px] font-medium"
              >
                Retour
              </button>
              <button
                type="button"
                disabled={!canGoStep3}
                onClick={() => {
                  setStep(3);
                  void runTest();
                }}
                className="h-11 rounded-lg bg-[#0B3B66] text-white text-[15px] font-medium disabled:opacity-40"
              >
                Tester
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="w-full aspect-video rounded-lg bg-[#F3F4F6] overflow-hidden flex items-center justify-center">
              {testing ? (
                <span className="text-[14px] text-[#4B5563]">Test en cours…</span>
              ) : testSnapshot ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={testSnapshot}
                  alt={name || 'Aperçu caméra'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span
                  role={testError ? 'alert' : undefined}
                  className={`text-[15px] font-semibold px-4 text-center ${
                    testError ? 'text-[#B91C1C]' : 'text-[#6B7280]'
                  }`}
                >
                  {testError ?? 'Aucun aperçu'}
                </span>
              )}
            </div>

            {testSucceeded && (
              <p className="text-[14px] font-medium text-[#0B3B66]">
                Image reçue
              </p>
            )}

            {localMixedBlocked && localUrls && !testing && (
              <div className="space-y-2 text-[13px] text-[#4B5563]">
                <p>
                  iPhone bloque <code className="font-mono text-[#111111]">http://</code>{' '}
                  dans une page <code className="font-mono text-[#111111]">https://</code>.
                </p>
                <a
                  href={localUrls.streamHtmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center h-9 px-3 rounded-lg border border-[#0B3B66] text-[#0B3B66] text-[13px] font-medium"
                >
                  Ouvrir le relais
                </a>
              </div>
            )}

            <div className="flex items-center justify-between text-[13px] text-[#4B5563] border-t border-[#E5E7EB] pt-3">
              <span>{name.trim()}</span>
              <span className="tabular-nums">
                {isLocalTarget ? 'Wi-Fi local' : 'À distance'} · Canal {activeChannelCode}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void runTest()}
                disabled={testing}
                className="h-11 rounded-lg border border-[#D1D5DB] bg-white text-[#111111] text-[15px] font-medium disabled:opacity-40"
              >
                Retester
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!canGoStep2 || !canGoStep3}
                className="h-11 rounded-lg bg-[#0B3B66] text-white text-[15px] font-medium disabled:opacity-40"
              >
                Enregistrer
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
