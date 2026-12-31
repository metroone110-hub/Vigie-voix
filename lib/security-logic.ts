import type {
  AlertFilter,
  AnalysisResult,
  RiskLevel,
  SecurityAlert,
} from './types';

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

export function getRiskLabel(level: RiskLevel): string {
  switch (level) {
    case 'critique':
      return 'Alerte critique';
    case 'attention':
      return 'À vérifier';
    case 'normal':
      return 'Rien de suspect';
  }
}

export function getMatchLabel(
  matchType: AnalysisResult['matchType'],
  matchedPersonName: string | null
): string {
  if (matchType === 'known' && matchedPersonName) {
    return `Proche reconnu : ${matchedPersonName}`;
  }
  if (matchType === 'known') {
    return 'Personne connue';
  }
  if (matchType === 'unknown') {
    return 'Personne inconnue';
  }
  return 'Aucune personne détectée';
}

export function buildVoiceScript(
  cameraName: string,
  result: Pick<
    AnalysisResult,
    'riskLevel' | 'voiceMessage' | 'matchType' | 'matchedPersonName' | 'summary'
  >
): string {
  const cleanZone = cameraName.trim() || 'caméra';
  const baseMessage = result.voiceMessage.trim();

  if (baseMessage.length > 0) {
    const alreadyMentionsZone = baseMessage
      .toLowerCase()
      .includes(cleanZone.toLowerCase());
    if (alreadyMentionsZone) {
      return baseMessage;
    }
    const prefix =
      result.riskLevel === 'critique'
        ? `Alerte sur ${cleanZone}.`
        : result.riskLevel === 'attention'
          ? `Attention sur ${cleanZone}.`
          : `Sur ${cleanZone}.`;
    return `${prefix} ${baseMessage}`;
  }

  if (result.matchType === 'known' && result.matchedPersonName) {
    return `Sur ${cleanZone}, c'est ${result.matchedPersonName}. ${result.summary}`.trim();
  }
  if (result.riskLevel === 'critique') {
    return `Alerte critique sur ${cleanZone}. ${result.summary}`.trim();
  }
  if (result.riskLevel === 'attention') {
    return `Attention sur ${cleanZone}. ${result.summary}`.trim();
  }
  return `Sur ${cleanZone}, ${result.summary || 'aucune activité suspecte détectée.'}`.trim();
}

export function sortAlertsNewestFirst(alerts: SecurityAlert[]): SecurityAlert[] {
  return [...alerts].sort((a, b) => {
    const ta = new Date(a.timestamp).getTime();
    const tb = new Date(b.timestamp).getTime();
    return tb - ta;
  });
}

export function filterAlerts(
  alerts: SecurityAlert[],
  filter: AlertFilter,
  query: string
): SecurityAlert[] {
  const normalizedQuery = query.trim().toLowerCase();

  return sortAlertsNewestFirst(alerts).filter((alert) => {
    if (filter === 'suspect' && alert.riskLevel === 'normal') {
      return false;
    }
    if (filter === 'unknown' && alert.matchType !== 'unknown') {
      return false;
    }
    if (filter === 'known' && alert.matchType !== 'known') {
      return false;
    }

    if (!normalizedQuery) return true;

    const haystack = [
      alert.cameraName,
      alert.summary,
      alert.voiceMessage,
      alert.matchedPersonName ?? '',
      ...alert.suspiciousSigns,
      getRiskLabel(alert.riskLevel),
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}

export function countAlertsByCategory(alerts: SecurityAlert[]): {
  total: number;
  suspect: number;
  unknown: number;
  known: number;
} {
  let suspect = 0;
  let unknown = 0;
  let known = 0;

  for (const alert of alerts) {
    if (alert.riskLevel === 'attention' || alert.riskLevel === 'critique') {
      suspect += 1;
    }
    if (alert.matchType === 'unknown') {
      unknown += 1;
    }
    if (alert.matchType === 'known') {
      known += 1;
    }
  }

  return { total: alerts.length, suspect, unknown, known };
}

/**
 * Computes a normalized motion change score between 0 and 100
 * from two equally sized RGBA pixel arrays.
 */
export function computeMotionScore(
  prevRgba: Uint8ClampedArray,
  nextRgba: Uint8ClampedArray,
  pixelThreshold = 24
): number {
  const len = Math.min(prevRgba.length, nextRgba.length);
  if (len < 4) return 0;

  let changedPixels = 0;
  let totalPixels = 0;

  for (let i = 0; i <= len - 4; i += 4) {
    const prevLuma =
      prevRgba[i] * 0.299 + prevRgba[i + 1] * 0.587 + prevRgba[i + 2] * 0.114;
    const nextLuma =
      nextRgba[i] * 0.299 + nextRgba[i + 1] * 0.587 + nextRgba[i + 2] * 0.114;

    if (Math.abs(nextLuma - prevLuma) >= pixelThreshold) {
      changedPixels += 1;
    }
    totalPixels += 1;
  }

  if (totalPixels === 0) return 0;
  return Number(((changedPixels / totalPixels) * 100).toFixed(1));
}

export function shouldTriggerAutoAnalysis(params: {
  motionScore: number;
  thresholdPercent: number;
  lastRunMs: number;
  nowMs: number;
  intervalSeconds: number;
  isBusy: boolean;
}): boolean {
  if (params.isBusy) return false;
  const elapsedMs = params.nowMs - params.lastRunMs;
  const cooldownMs = Math.max(3, params.intervalSeconds) * 1000;
  if (elapsedMs < cooldownMs) return false;
  return params.motionScore >= params.thresholdPercent;
}

export function formatFrenchTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatFrenchDateLabel(
  isoTimestamp: string,
  now = new Date()
): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return 'Date inconnue';

  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return `Aujourd'hui · ${formatFrenchTime(isoTimestamp)}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) {
    return `Hier · ${formatFrenchTime(isoTimestamp)}`;
  }

  return `${date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
  })} · ${formatFrenchTime(isoTimestamp)}`;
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
