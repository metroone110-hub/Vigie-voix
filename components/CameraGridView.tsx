'use client';

import React, { useMemo, useState } from 'react';
import {
  Pause,
  Play,
  Plus,
  RefreshCw,
  Settings2,
  Shield,
  Wifi,
} from 'lucide-react';
import type { CameraZone, SecurityAlert } from '@/lib/types';
import {
  getConnectionLabel,
  getScheduleLabel,
  getSensitivityLabel,
} from '@/lib/camera-url';
import { formatFrenchTime } from '@/lib/security-logic';
import CameraImage from './CameraImage';
import RiskLabel from './RiskLabel';
import CameraSettingsSheet from './CameraSettingsSheet';

interface CameraGridViewProps {
  cameras: CameraZone[];
  alerts: SecurityAlert[];
  sessionPasswords: Record<string, string>;
  bridgeConfigured: boolean;
  bridgeSyncActive: boolean;
  bridgeToken: string;
  onChangeBridgeToken: (token: string) => void;
  onToggleBridgeSync: () => void;
  onSyncBridgeNow: () => void;
  onOpenCamera: (cameraId: string) => void;
  onSaveCamera: (camera: CameraZone, sessionPassword: string) => void;
  onToggleArmed: (cameraId: string) => void;
  onDeleteCamera: (cameraId: string) => void;
  onOpenGuide: () => void;
}

export default function CameraGridView({
  cameras,
  alerts,
  sessionPasswords,
  bridgeConfigured,
  bridgeSyncActive,
  bridgeToken,
  onChangeBridgeToken,
  onToggleBridgeSync,
  onSyncBridgeNow,
  onOpenCamera,
  onSaveCamera,
  onToggleArmed,
  onDeleteCamera,
  onOpenGuide,
}: CameraGridViewProps) {
  const [editingCamera, setEditingCamera] = useState<CameraZone | null | undefined>(
    undefined
  );

  const latestByCamera = useMemo(() => {
    const map = new Map<string, SecurityAlert>();
    for (const alert of alerts) {
      if (!map.has(alert.cameraId)) {
        map.set(alert.cameraId, alert);
      }
    }
    return map;
  }, [alerts]);

  const stats = useMemo(() => {
    let armedCount = 0;
    let wifiCount = 0;
    for (const cam of cameras) {
      if (cam.armed !== false) armedCount += 1;
      if (cam.connectionType === 'wifi_direct') wifiCount += 1;
    }
    return { armedCount, wifiCount };
  }, [cameras]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
            Mes caméras
          </h1>
          <p className="mt-1 text-sm text-[#4B5563] tabular-nums">
            {cameras.length} caméras · {stats.armedCount} actives · {stats.wifiCount} configurées en Wi-Fi
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenGuide}
            className="text-sm font-medium text-[#0F4C81] hover:text-[#0C3D68] underline underline-offset-4 whitespace-nowrap min-h-[44px] inline-flex items-center"
          >
            Aide connexion
          </button>
          <button
            type="button"
            onClick={() => setEditingCamera(null)}
            className="h-11 px-4 inline-flex items-center gap-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0C3D68] active:scale-[0.99] rounded-xl transition-all whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Ajouter une caméra</span>
          </button>
        </div>
      </div>

      {/* 2x2 Hik-Connect style camera grid */}
      <section
        aria-label="Grille de vos caméras"
        className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6"
      >
        {cameras.map((cam) => {
          const latest = latestByCamera.get(cam.id);
          const isArmed = cam.armed !== false;
          const previewSrc =
            latest?.imageUrl || cam.previewImageUrl || '/images/cam-portail.jpg';
          const hasSessionPassword = Boolean(sessionPasswords[cam.id]);

          return (
            <article
              key={cam.id}
              className="bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden flex flex-col"
            >
              {/* Camera visual preview */}
              <button
                type="button"
                onClick={() => onOpenCamera(cam.id)}
                className="relative aspect-video w-full bg-[#0E1116] text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F4C81]"
              >
                <CameraImage
                  src={previewSrc}
                  alt={`Vue caméra ${cam.name}`}
                  className={`w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02] ${
                    isArmed ? '' : 'opacity-60 grayscale'
                  }`}
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 pt-12 pb-3.5 flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-white truncate">
                      {cam.name}
                    </h2>
                    <p className="text-xs text-slate-200 truncate">
                      {latest
                        ? `${formatFrenchTime(latest.timestamp)} · ${latest.summary}`
                        : cam.locationHint}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-slate-100 whitespace-nowrap shrink-0">
                    {isArmed ? 'Active' : 'En pause'}
                  </span>
                </div>
              </button>

              {/* Metadata & controls */}
              <div className="p-4 flex flex-col gap-3.5 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#4B5563] min-w-0 truncate">
                    {cam.connectionType === 'wifi_direct' ? (
                      <Wifi className="w-3.5 h-3.5 text-[#0F4C81] shrink-0" aria-hidden="true" />
                    ) : (
                      <Shield className="w-3.5 h-3.5 text-[#6B7280] shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">
                      {getConnectionLabel(cam)} · {getScheduleLabel(cam.schedule)} · Sensibilité {getSensitivityLabel(cam.sensitivity).toLowerCase()}
                    </span>
                  </span>
                  {latest && <RiskLabel level={latest.riskLevel} size="sm" />}
                </div>

                {cam.connectionType === 'wifi_direct' && (
                  <p className="text-xs text-[#6B7280] truncate">
                    {cam.wifiNetworkName ? `Wi-Fi : ${cam.wifiNetworkName} · ` : ''}
                    {hasSessionPassword
                      ? 'Mot de passe chargé pour cette session'
                      : 'Mot de passe non saisi (ouvrez Réglages)'}
                  </p>
                )}

                <div className="mt-auto pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenCamera(cam.id)}
                    className="flex-1 h-10 px-3.5 inline-flex items-center justify-center text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0C3D68] rounded-xl transition-colors whitespace-nowrap"
                  >
                    Ouvrir / Analyser
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditingCamera(cam)}
                    aria-label={`Réglages de ${cam.name}`}
                    className="h-10 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#374151] bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded-xl transition-colors whitespace-nowrap"
                  >
                    <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Réglages</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleArmed(cam.id)}
                    aria-label={
                      isArmed
                        ? `Mettre en pause ${cam.name}`
                        : `Réactiver ${cam.name}`
                    }
                    className="h-10 w-10 inline-flex items-center justify-center rounded-xl border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F3F4F6] transition-colors shrink-0"
                  >
                    {isArmed ? (
                      <Pause className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Play className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {/* Automatic bridge reception status strip */}
      <section className="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-base font-bold text-[#111827]">
            Réception automatique (Relais)
          </h2>
          <p className="text-sm text-[#4B5563] leading-relaxed">
            {bridgeConfigured
              ? 'Le serveur est prêt à recevoir vos photos automatiquement. Saisissez votre jeton en mémoire pour synchroniser les alertes entrantes.'
              : 'Pour recevoir automatiquement les alertes d’un relais Wi-Fi ou boîtier Hikvision sans rien toucher, définissez VIGIE_BRIDGE_TOKEN dans les Secrets du serveur.'}
          </p>
        </div>

        {bridgeConfigured && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              type="password"
              value={bridgeToken}
              onChange={(e) => onChangeBridgeToken(e.target.value)}
              placeholder="Jeton de session"
              aria-label="Jeton du relais pour cette session"
              className="h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
            <button
              type="button"
              onClick={onSyncBridgeNow}
              className="h-10 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F4C81] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-xl whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Actualiser</span>
            </button>
            <button
              type="button"
              onClick={onToggleBridgeSync}
              className={`h-10 px-3.5 text-xs font-semibold rounded-xl whitespace-nowrap ${
                bridgeSyncActive
                  ? 'bg-[#111827] text-white'
                  : 'bg-[#F3F4F6] text-[#374151] hover:bg-[#E5E7EB]'
              }`}
            >
              {bridgeSyncActive ? 'Sync auto. active' : 'Activer sync auto.'}
            </button>
          </div>
        )}
      </section>

      {editingCamera !== undefined && (
        <CameraSettingsSheet
          camera={editingCamera}
          initialPassword={
            editingCamera ? sessionPasswords[editingCamera.id] ?? '' : ''
          }
          canDelete={cameras.length > 1}
          onClose={() => setEditingCamera(undefined)}
          onDelete={(id) => {
            onDeleteCamera(id);
            setEditingCamera(undefined);
          }}
          onSave={(updated, password) => {
            onSaveCamera(updated, password);
            setEditingCamera(undefined);
          }}
        />
      )}
    </div>
  );
}
