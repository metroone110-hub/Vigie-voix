import type { MatchType, RiskLevel, StreamQuality, VisitEvent } from './types';

export type RelayErrorMessage =
  | 'Relais éteint'
  | 'Mot de passe refusé'
  | 'Caméra introuvable';

export interface Go2RtcUrls {
  baseUrl: string;
  snapshotUrl: string;
  hlsUrl: string;
  mseWsUrl: string;
  mp4Url: string;
}

/**
 * Accepts http/https relay URLs and strips trailing slashes and path noise.
 * Rejects dangerous schemes (javascript:, data:, file:, etc.).
 */
export function normalizeRelayBaseUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (!parsed.hostname) return null;
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.protocol}//${parsed.host}${cleanPath}`;
  } catch {
    return null;
  }
}

export function slugifyStreamName(rawName: string): string {
  const cleaned = rawName
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'camera';
}

export function buildGo2RtcUrls(
  relayBaseUrl: string,
  streamName: string
): Go2RtcUrls | null {
  const baseUrl = normalizeRelayBaseUrl(relayBaseUrl);
  if (!baseUrl) return null;

  const safeStream = encodeURIComponent(streamName.trim() || 'camera');
  const wsBase = baseUrl.replace(/^http/i, 'ws');

  return {
    baseUrl,
    snapshotUrl: `${baseUrl}/api/frame.jpeg?src=${safeStream}`,
    hlsUrl: `${baseUrl}/api/stream.m3u8?src=${safeStream}`,
    mseWsUrl: `${wsBase}/api/ws?src=${safeStream}`,
    mp4Url: `${baseUrl}/api/stream.mp4?src=${safeStream}`,
  };
}

/**
 * Blocks loopback, private, and link-local hosts when checking relay URLs server-side.
 */
export function isPublicHttpsHost(urlString: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return false;
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '::1' ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd')
  ) {
    return false;
  }

  // IPv4 literal check
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return false;
    if (a === 169 && b === 254) return false;
    if (a === 192 && b === 168) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
  }

  return host.includes('.');
}

export function classifyRelayError(params: {
  status?: number;
  bodyText?: string;
  networkError?: boolean;
}): RelayErrorMessage {
  const text = (params.bodyText ?? '').toLowerCase();

  if (
    params.status === 401 ||
    params.status === 403 ||
    text.includes('unauthorized') ||
    text.includes('401') ||
    text.includes('wrong password') ||
    text.includes('auth') ||
    text.includes('cloudflare access')
  ) {
    return 'Mot de passe refusé';
  }

  if (
    params.networkError ||
    params.status === 502 ||
    params.status === 503 ||
    params.status === 504 ||
    params.status === 521 ||
    params.status === 522 ||
    params.status === 523 ||
    params.status === 530 ||
    text.includes('timeout') ||
    text.includes('econnrefused') ||
    text.includes('abort')
  ) {
    return 'Relais éteint';
  }

  return 'Caméra introuvable';
}

export function formatTimeShort(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatVisitLine(params: {
  personName?: string | null;
  matchType?: MatchType;
  timestamp?: string;
}): string {
  if (!params.timestamp) return '';
  const time = formatTimeShort(params.timestamp);
  const label =
    params.matchType === 'known' && params.personName?.trim()
      ? params.personName.trim()
      : params.matchType === 'unknown'
        ? 'Inconnu'
        : 'Passage';
  return `${label}, ${time}`;
}

export function formatPersonLabel(
  personName: string | null,
  matchType: MatchType,
  riskLevel: RiskLevel
): string {
  if (matchType === 'known' && personName?.trim()) {
    return personName.trim();
  }
  if (riskLevel === 'critique') {
    return 'Alerte';
  }
  if (matchType === 'unknown') {
    return 'Inconnu';
  }
  return 'Passage';
}

export function buildShortVoicePhrase(params: {
  personName: string | null;
  matchType: MatchType;
  riskLevel: RiskLevel;
  cameraName: string;
}): string {
  const zone = params.cameraName.trim() || 'la porte';
  if (params.matchType === 'known' && params.personName?.trim()) {
    return `${params.personName.trim()} est devant ${zone}.`;
  }
  if (params.riskLevel === 'critique') {
    return `Alerte devant ${zone}.`;
  }
  if (params.matchType === 'unknown') {
    return `Inconnu devant ${zone}.`;
  }
  return `Mouvement devant ${zone}.`;
}

export function groupVisitsByDay(
  visits: VisitEvent[],
  now = new Date()
): Array<{ label: string; items: VisitEvent[] }> {
  const sorted = [...visits].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  const groups = new Map<string, VisitEvent[]>();

  for (const visit of sorted) {
    const d = new Date(visit.timestamp);
    if (Number.isNaN(d.getTime())) continue;

    let label: string;
    const isToday =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday =
      d.getFullYear() === yesterday.getFullYear() &&
      d.getMonth() === yesterday.getMonth() &&
      d.getDate() === yesterday.getDate();

    if (isToday) {
      label = "Aujourd'hui";
    } else if (isYesterday) {
      label = 'Hier';
    } else {
      label = d.toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'short',
      });
    }

    const list = groups.get(label) ?? [];
    list.push(visit);
    groups.set(label, list);
  }

  return Array.from(groups.entries()).map(([label, items]) => ({
    label,
    items,
  }));
}

export function buildGo2RtcYaml(
  streamName: string,
  quality: StreamQuality = '102'
): string {
  const safeName = slugifyStreamName(streamName);
  return `streams:
  ${safeName}:
    - rtsp://admin:MOT_DE_PASSE@IP_CAMERA:554/Streaming/Channels/${quality}
    - ffmpeg:${safeName}#video=h264

api:
  listen: ":1984"`;
}
