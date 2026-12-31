import type { CameraConfig, KnownPerson, VisitEvent } from './types';

// Version 2 keys intentionally start clean with zero mock/demo data
const KEYS = {
  cameras: 'vigie_voix_v2_cameras',
  visits: 'vigie_voix_v2_visits',
  people: 'vigie_voix_v2_people',
  voice: 'vigie_voix_v2_voice_enabled',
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

export function loadCameras(): CameraConfig[] {
  const data = readJson<CameraConfig[]>(KEYS.cameras, []);
  return Array.isArray(data) ? data : [];
}

export function saveCameras(cameras: CameraConfig[]): boolean {
  return writeJson(KEYS.cameras, cameras);
}

export function loadVisits(): VisitEvent[] {
  const data = readJson<VisitEvent[]>(KEYS.visits, []);
  return Array.isArray(data) ? data : [];
}

export function saveVisits(visits: VisitEvent[]): boolean {
  return writeJson(KEYS.visits, visits.slice(0, 60));
}

export function loadPeople(): KnownPerson[] {
  const data = readJson<KnownPerson[]>(KEYS.people, []);
  return Array.isArray(data) ? data : [];
}

export function savePeople(people: KnownPerson[]): boolean {
  return writeJson(KEYS.people, people);
}

export function loadVoiceEnabled(): boolean {
  return readJson<boolean>(KEYS.voice, true);
}

export function saveVoiceEnabled(enabled: boolean): boolean {
  return writeJson(KEYS.voice, enabled);
}

export function compressImageFile(
  file: File,
  maxSide = 640,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Fichier illisible'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format non géré'));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Erreur image'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
