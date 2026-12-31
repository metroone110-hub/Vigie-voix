import type { RiskLevel } from './types';

export function normalizeRiskLevel(raw: unknown): RiskLevel {
  if (typeof raw !== 'string') return 'attention';
  const value = raw.trim().toLowerCase();
  if (value === 'normal' || value === 'faible' || value === 'low') {
    return 'normal';
  }
  if (
    value === 'critique' ||
    value === 'critical' ||
    value === 'urgent' ||
    value === 'high' ||
    value === 'eleve' ||
    value === 'élevé'
  ) {
    return 'critique';
  }
  return 'attention';
}

export function sanitizeImageMimeType(mime: string | undefined): string {
  if (!mime) return 'image/jpeg';
  const clean = mime.trim().toLowerCase();
  if (clean === 'image/png' || clean === 'image/webp' || clean === 'image/jpeg') {
    return clean;
  }
  if (clean === 'image/jpg') return 'image/jpeg';
  return 'image/jpeg';
}

export function splitDataUrl(dataUrl: string): {
  mimeType: string;
  base64: string;
} | null {
  const match = /^data:([^;,]+);base64,([\s\S]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  return {
    mimeType: sanitizeImageMimeType(match[1]),
    base64: match[2],
  };
}
