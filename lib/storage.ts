import type {
  CameraZone,
  KnownPerson,
  SecurityAlert,
  VoiceSettings,
} from './types';
import {
  DEFAULT_ALERTS,
  DEFAULT_CAMERAS,
  DEFAULT_KNOWN_PEOPLE,
  DEFAULT_VOICE_SETTINGS,
} from './seed-data';

const STORAGE_KEYS = {
  cameras: 'vigie_voix_cameras_v1',
  people: 'vigie_voix_people_v1',
  alerts: 'vigie_voix_alerts_v1',
  voice: 'vigie_voix_voice_v1',
} as const;

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadCameras(): CameraZone[] {
  const data = readJson<CameraZone[]>(STORAGE_KEYS.cameras, DEFAULT_CAMERAS);
  return Array.isArray(data) && data.length > 0 ? data : DEFAULT_CAMERAS;
}

export function saveCameras(cameras: CameraZone[]): boolean {
  return writeJson(STORAGE_KEYS.cameras, cameras);
}

export function loadKnownPeople(): KnownPerson[] {
  const data = readJson<KnownPerson[]>(STORAGE_KEYS.people, DEFAULT_KNOWN_PEOPLE);
  return Array.isArray(data) ? data : DEFAULT_KNOWN_PEOPLE;
}

export function saveKnownPeople(people: KnownPerson[]): boolean {
  return writeJson(STORAGE_KEYS.people, people);
}

export function loadAlerts(): SecurityAlert[] {
  const data = readJson<SecurityAlert[]>(STORAGE_KEYS.alerts, DEFAULT_ALERTS);
  return Array.isArray(data) ? data : DEFAULT_ALERTS;
}

export function saveAlerts(alerts: SecurityAlert[]): boolean {
  // Keep the 40 most recent entries to stay comfortably within mobile localStorage limits
  return writeJson(STORAGE_KEYS.alerts, alerts.slice(0, 40));
}

export function loadVoiceSettings(): VoiceSettings {
  const data = readJson<Partial<VoiceSettings>>(
    STORAGE_KEYS.voice,
    DEFAULT_VOICE_SETTINGS
  );
  return { ...DEFAULT_VOICE_SETTINGS, ...data };
}

export function saveVoiceSettings(settings: VoiceSettings): boolean {
  return writeJson(STORAGE_KEYS.voice, settings);
}

/**
 * Compresses an image file or URL into a compact JPEG data URL for fast upload and storage.
 */
export function compressImageFileToDataUrl(
  file: File,
  maxSide = 960,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire ce fichier image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format image non pris en charge.'));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Impossible de préparer l’image pour l’analyse.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function imageUrlToDataUrl(
  url: string,
  maxSide = 960,
  quality = 0.8
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => reject(new Error('Impossible de charger cette image.'));
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Erreur de conversion d’image.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.src = url;
  });
}
