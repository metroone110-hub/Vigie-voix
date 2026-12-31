'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import type {
  CameraConnectionType,
  CameraSchedule,
  CameraSensitivity,
  CameraZone,
} from '@/lib/types';
import {
  buildBridgeScriptSnippet,
  buildCameraUrls,
  isMixedContentBlocked,
  sanitizeChannelCode,
  sanitizeHostInput,
  sanitizeHttpUrl,
  sanitizePort,
} from '@/lib/camera-url';

type SheetTab = 'wifi' | 'advanced' | 'bridge';

interface CameraSettingsSheetProps {
  camera: CameraZone | null; // null => creating new camera
  initialPassword?: string;
  onSave: (camera: CameraZone, sessionPassword: string) => void;
  onDelete?: (cameraId: string) => void;
  onClose: () => void;
  canDelete: boolean;
}

export default function CameraSettingsSheet({
  camera,
  initialPassword = '',
  onSave,
  onDelete,
  onClose,
  canDelete,
}: CameraSettingsSheetProps) {
  const [activeTab, setActiveTab] = useState<SheetTab>('wifi');
  const [name, setName] = useState(camera?.name ?? '');
  const [locationHint, setLocationHint] = useState(camera?.locationHint ?? '');
  const [hikChannel, setHikChannel] = useState(camera?.hikChannel ?? 'Canal 5');
  const [connectionType, setConnectionType] = useState<CameraConnectionType>(
    camera?.connectionType ?? 'wifi_direct'
  );
  const [wifiNetworkName, setWifiNetworkName] = useState(
    camera?.wifiNetworkName ?? ''
  );
  const [host, setHost] = useState(camera?.host ?? '192.168.1.64');
  const [port, setPort] = useState(String(camera?.port ?? 80));
  const [channelCode, setChannelCode] = useState(camera?.channelCode ?? '101');
  const [username, setUsername] = useState(camera?.username ?? 'admin');
  const [password, setPassword] = useState(initialPassword);
  const [showPassword, setShowPassword] = useState(false);
  const [streamUrl, setStreamUrl] = useState(camera?.streamUrl ?? '');

  const [armed, setArmed] = useState(camera?.armed ?? true);
  const [schedule, setSchedule] = useState<CameraSchedule>(
    camera?.schedule ?? 'always'
  );
  const [sensitivity, setSensitivity] = useState<CameraSensitivity>(
    camera?.sensitivity ?? 'normal'
  );
  const [voiceOnPersonOnly, setVoiceOnPersonOnly] = useState(
    camera?.voiceOnPersonOnly ?? true
  );
  const [customPrompt, setCustomPrompt] = useState(camera?.customPrompt ?? '');

  const [formError, setFormError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const builtUrls = useMemo(
    () =>
      buildCameraUrls({
        host,
        port: sanitizePort(port),
        channelCode,
        streamUrl,
      }),
    [host, port, channelCode, streamUrl]
  );

  const originUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://VOTRE-APP';

  const bridgeSnippet = useMemo(
    () =>
      buildBridgeScriptSnippet({
        endpointUrl: `${originUrl}/api/bridge/frame`,
        cameraHost: host,
        channelCode,
        cameraName: name || 'Caméra',
        username,
      }),
    [originUrl, host, channelCode, name, username]
  );

  const handleTestWifi = async () => {
    setTestResult(null);
    const targetUrl = builtUrls.customStreamUrl || builtUrls.snapshotUrl;
    if (!targetUrl || builtUrls.error) {
      setTestResult({
        ok: false,
        message: builtUrls.error || 'Adresse de caméra invalide.',
      });
      return;
    }

    if (
      typeof window !== 'undefined' &&
      isMixedContentBlocked(window.location.protocol, targetUrl)
    ) {
      setTestResult({
        ok: false,
        message:
          'Ce site est ouvert en HTTPS : votre navigateur bloque l’accès direct en HTTP local (192.168…). Pour lire la caméra sans blocage, utilisez le relais automatique (onglet Relais) ou une adresse HTTPS locale.',
      });
      return;
    }

    setTesting(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);

    try {
      const headers: Record<string, string> = {};
      if (username.trim() && password) {
        headers.Authorization = `Basic ${btoa(`${username.trim()}:${password}`)}`;
      }
      const res = await fetch(targetUrl, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      if (res.ok) {
        setTestResult({
          ok: true,
          message: 'Connexion réussie : la caméra répond bien sur ce réseau Wi-Fi.',
        });
      } else if (res.status === 401) {
        setTestResult({
          ok: false,
          message:
            'Caméra trouvée, mais elle demande une authentification Digest Hikvision ou un mot de passe différent. Utilisez l’onglet Relais pour une lecture automatique fiable.',
        });
      } else {
        setTestResult({
          ok: false,
          message: `La caméra a répondu avec le code ${res.status}. Vérifiez le canal (ex. 101 ou 201) et l’identifiant.`,
        });
      }
    } catch {
      setTestResult({
        ok: false,
        message:
          'Impossible de joindre cette adresse depuis ce navigateur. Vérifiez que votre téléphone est connecté au Wi-Fi de la caméra, ou utilisez le relais automatique.',
      });
    } finally {
      window.clearTimeout(timeoutId);
      setTesting(false);
    }
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(bridgeSnippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError('Indiquez un nom simple pour cette caméra.');
      setActiveTab('wifi');
      return;
    }

    if (streamUrl.trim().length > 0 && !sanitizeHttpUrl(streamUrl)) {
      setFormError('L’URL directe doit commencer par http:// ou https://.');
      setActiveTab('wifi');
      return;
    }

    const updated: CameraZone = {
      id: camera?.id ?? `cam-${Date.now()}`,
      name: cleanName,
      locationHint: locationHint.trim() || 'Zone surveillée',
      hikChannel: hikChannel.trim() || `Canal ${channelCode}`,
      connectionType,
      wifiNetworkName: wifiNetworkName.trim() || undefined,
      host: sanitizeHostInput(host) || undefined,
      port: sanitizePort(port),
      channelCode: sanitizeChannelCode(channelCode),
      username: username.trim() || 'admin',
      streamUrl: streamUrl.trim() ? sanitizeHttpUrl(streamUrl) ?? undefined : undefined,
      armed,
      schedule,
      sensitivity,
      voiceOnPersonOnly,
      customPrompt: customPrompt.trim() || undefined,
      previewImageUrl: camera?.previewImageUrl,
    };

    onSave(updated, password);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-sheet-title"
    >
      <div className="w-full sm:max-w-xl max-h-[92vh] bg-white rounded-t-3xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="px-5 pt-3 sm:pt-5 pb-4 border-b border-[#E5E7EB] shrink-0">
          <div
            className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] mx-auto mb-3"
            aria-hidden="true"
          />
          <div className="flex items-center justify-between gap-4">
            <h2
              id="camera-sheet-title"
              className="text-lg font-bold text-[#111827] truncate"
            >
              {camera ? `Configurer · ${camera.name}` : 'Ajouter une caméra'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer la fenêtre de réglage"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Sections de configuration caméra"
            className="mt-4 grid grid-cols-3 gap-1 p-1 bg-[#E8ECF1] rounded-xl"
          >
            {(
              [
                { id: 'wifi', label: 'Connexion Wi-Fi' },
                { id: 'advanced', label: 'Options avancées' },
                { id: 'bridge', label: 'Relais auto.' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[38px] px-2 text-xs sm:text-sm font-medium rounded-lg transition-all whitespace-nowrap ${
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
        </div>

        {/* Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 py-5 space-y-4"
        >
          {activeTab === 'wifi' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#374151] block">
                    Nom de la caméra
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex. Portail, Cour, Salon"
                    className="w-full h-11 px-3.5 text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#374151] block">
                    Mode de connexion
                  </span>
                  <span className="relative block">
                    <select
                      value={connectionType}
                      onChange={(e) =>
                        setConnectionType(e.target.value as CameraConnectionType)
                      }
                      className="w-full h-11 pl-3.5 pr-9 appearance-none text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                    >
                      <option value="wifi_direct">Wi-Fi local (IP + mot de passe)</option>
                      <option value="bridge">Relais automatique</option>
                      <option value="phone">Mode téléphone seul</option>
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#374151] block">
                    Nom du Wi-Fi de la caméra
                  </span>
                  <input
                    type="text"
                    value={wifiNetworkName}
                    onChange={(e) => setWifiNetworkName(e.target.value)}
                    placeholder="Ex. Wi-Fi Caméra ou Livebox"
                    className="w-full h-11 px-3.5 text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#374151] block">
                    Repère / zone
                  </span>
                  <input
                    type="text"
                    value={locationHint}
                    onChange={(e) => setLocationHint(e.target.value)}
                    placeholder="Ex. Devant la porte d’entrée"
                    className="w-full h-11 px-3.5 text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                  />
                </label>
              </div>

              {connectionType === 'wifi_direct' && (
                <div className="pt-3 border-t border-[#F3F4F6] space-y-3.5">
                  <div className="grid grid-cols-12 gap-3">
                    <label className="col-span-7 space-y-1">
                      <span className="text-xs font-semibold text-[#374151] block">
                        Adresse IP locale
                      </span>
                      <input
                        type="text"
                        value={host}
                        onChange={(e) => setHost(e.target.value)}
                        placeholder="192.168.1.64"
                        className="w-full h-11 px-3.5 text-sm font-mono tabular-nums text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                      />
                    </label>
                    <label className="col-span-2 space-y-1">
                      <span className="text-xs font-semibold text-[#374151] block">
                        Port
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={65535}
                        value={port}
                        onChange={(e) => setPort(e.target.value)}
                        className="w-full h-11 px-2.5 text-sm font-mono tabular-nums text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                      />
                    </label>
                    <label className="col-span-3 space-y-1">
                      <span className="text-xs font-semibold text-[#374151] block">
                        Canal
                      </span>
                      <input
                        type="text"
                        value={channelCode}
                        onChange={(e) => setChannelCode(e.target.value)}
                        placeholder="101"
                        className="w-full h-11 px-3 text-sm font-mono tabular-nums text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <label className="space-y-1">
                      <span className="text-xs font-semibold text-[#374151] block">
                        Identifiant caméra
                      </span>
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        autoComplete="off"
                        placeholder="admin"
                        className="w-full h-11 px-3.5 text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-xs font-semibold text-[#374151] block">
                        Mot de passe de la caméra
                      </span>
                      <span className="relative block">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          autoComplete="new-password"
                          placeholder="Mot de passe défini sur la caméra"
                          className="w-full h-11 pl-3.5 pr-10 text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={
                            showPassword
                              ? 'Masquer le mot de passe'
                              : 'Afficher le mot de passe'
                          }
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center text-[#6B7280] hover:text-[#111827]"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </span>
                    </label>
                  </div>

                  <p className="text-xs text-[#6B7280] leading-relaxed">
                    Par sécurité, le mot de passe de votre caméra reste uniquement en mémoire pendant votre session et n’est jamais sauvegardé dans le cloud.
                  </p>

                  <label className="space-y-1 block">
                    <span className="text-xs font-semibold text-[#374151] block">
                      Adresse directe personnalisée (facultatif)
                    </span>
                    <input
                      type="url"
                      value={streamUrl}
                      onChange={(e) => setStreamUrl(e.target.value)}
                      placeholder="https://…/snapshot.jpg ou flux MJPEG"
                      className="w-full h-11 px-3.5 text-sm font-mono text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                    />
                  </label>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleTestWifi()}
                      disabled={testing}
                      className="h-10 px-4 inline-flex items-center gap-2 text-sm font-semibold text-[#0F4C81] bg-[#EFF6FF] hover:bg-[#DBEAFE] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                    >
                      {testing ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Wifi className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>Tester la connexion Wi-Fi</span>
                    </button>

                    {builtUrls.snapshotUrl && (
                      <span className="text-xs text-[#6B7280] font-mono truncate max-w-full">
                        {builtUrls.snapshotUrl}
                      </span>
                    )}
                  </div>

                  {testResult && (
                    <div
                      role="status"
                      className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                        testResult.ok
                          ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                          : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                      }`}
                    >
                      {testResult.message}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {activeTab === 'advanced' && (
            <div className="space-y-4">
              <label className="flex items-center justify-between gap-4 py-2 cursor-pointer">
                <div>
                  <span className="text-sm font-semibold text-[#111827] block">
                    Surveillance active
                  </span>
                  <span className="text-xs text-[#6B7280]">
                    Désactivez temporairement sans supprimer la caméra.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={armed}
                  onChange={(e) => setArmed(e.target.checked)}
                  className="w-5 h-5 accent-[#0F4C81]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#F3F4F6]">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#374151] block">
                    Horaire d’alerte
                  </span>
                  <span className="relative block">
                    <select
                      value={schedule}
                      onChange={(e) =>
                        setSchedule(e.target.value as CameraSchedule)
                      }
                      className="w-full h-11 pl-3.5 pr-9 appearance-none text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                    >
                      <option value="always">24h/24</option>
                      <option value="night">Nuit uniquement (22h–06h)</option>
                      <option value="day">Jour uniquement (06h–22h)</option>
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  </span>
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#374151] block">
                    Sensibilité de détection
                  </span>
                  <span className="relative block">
                    <select
                      value={sensitivity}
                      onChange={(e) =>
                        setSensitivity(e.target.value as CameraSensitivity)
                      }
                      className="w-full h-11 pl-3.5 pr-9 appearance-none text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                    >
                      <option value="low">Faible (gros mouvements)</option>
                      <option value="normal">Normale</option>
                      <option value="high">Élevée (très sensible)</option>
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  </span>
                </label>
              </div>

              <label className="flex items-center justify-between gap-4 py-2 cursor-pointer border-t border-[#F3F4F6] pt-3">
                <div>
                  <span className="text-sm font-semibold text-[#111827] block">
                    Parler uniquement pour une personne ou un risque
                  </span>
                  <span className="text-xs text-[#6B7280]">
                    Évite les annonces inutiles quand il n’y a rien devant la caméra.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={voiceOnPersonOnly}
                  onChange={(e) => setVoiceOnPersonOnly(e.target.checked)}
                  className="w-5 h-5 accent-[#0F4C81]"
                />
              </label>

              <label className="space-y-1.5 block pt-2 border-t border-[#F3F4F6]">
                <span className="text-xs font-semibold text-[#374151] block">
                  Consigne IA personnalisée pour cette caméra
                </span>
                <textarea
                  rows={3}
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Ex. Préviens-moi immédiatement si quelqu’un touche le vélo ou reste devant le portail."
                  className="w-full px-3.5 py-2.5 text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81] resize-none"
                />
              </label>
            </div>
          )}

          {activeTab === 'bridge' && (
            <div className="space-y-3.5">
              <p className="text-sm text-[#374151] leading-relaxed">
                Les navigateurs HTTPS bloquent parfois les flux HTTP locaux (<span className="font-mono text-xs">192.168.x.x</span>) et l’authentification Digest Hikvision. Pour une connexion <strong>100 % automatique</strong> (même hors de chez vous), ce petit script récupère l’image sur votre Wi-Fi et l’envoie directement à Vigie Voix.
              </p>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#374151]">
                    Script relais prêt pour « {name || 'Caméra'} »
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopySnippet()}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F4C81] hover:text-[#0C3D68] min-h-[32px]"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copier</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="w-full overflow-x-auto rounded-xl bg-[#0F172A] text-[#E2E8F0] p-3.5 text-[11px] leading-relaxed font-mono">
                  {bridgeSnippet}
                </pre>
              </div>

              <p className="text-xs text-[#6B7280] leading-relaxed">
                Définissez un jeton <span className="font-mono">VIGIE_BRIDGE_TOKEN</span> (au moins 8 caractères) dans les Secrets du serveur, puis lancez le script sur un PC ou mini-boîtier relié au même Wi-Fi que votre caméra.
              </p>
            </div>
          )}

          {formError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {formError}
            </p>
          )}

          {/* Footer actions */}
          <div className="pt-4 border-t border-[#E5E7EB] flex items-center justify-between gap-3">
            {camera && canDelete && onDelete ? (
              <button
                type="button"
                onClick={() => onDelete(camera.id)}
                className="min-h-[44px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] rounded-xl transition-colors"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Supprimer</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-11 px-4 text-sm font-medium text-[#374151] hover:bg-[#F3F4F6] rounded-xl transition-colors"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="h-11 px-5 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0C3D68] rounded-xl transition-colors whitespace-nowrap"
              >
                {camera ? 'Enregistrer' : 'Ajouter la caméra'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
