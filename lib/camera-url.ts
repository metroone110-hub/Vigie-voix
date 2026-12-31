import type { CameraSchedule, CameraSensitivity, CameraZone } from './types';

export interface BuiltCameraUrls {
  snapshotUrl: string | null;
  customStreamUrl: string | null;
  error: string | null;
}

const VALID_PROTOCOLS = new Set(['http:', 'https:']);

export function sanitizeHttpUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (!VALID_PROTOCOLS.has(parsed.protocol)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeHostInput(rawHost: string | undefined): string {
  if (!rawHost) return '';
  return rawHost
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/[^a-zA-Z0-9.:[\]-]/g, '');
}

export function sanitizePort(rawPort: number | string | undefined): number {
  const num = typeof rawPort === 'number' ? rawPort : Number(rawPort);
  if (!Number.isInteger(num) || num < 1 || num > 65535) {
    return 80;
  }
  return num;
}

export function sanitizeChannelCode(rawChannel: string | undefined): string {
  const clean = (rawChannel ?? '101').replace(/[^0-9]/g, '');
  if (clean.length === 0) return '101';
  return clean.slice(0, 4);
}

/**
 * Builds safe HTTP(S) camera snapshot/stream URLs from user settings.
 * Passwords are never embedded inside generated URLs for safety.
 */
export function buildCameraUrls(
  camera: Pick<CameraZone, 'host' | 'port' | 'channelCode' | 'streamUrl'>,
  preferHttps = false
): BuiltCameraUrls {
  const customStreamUrl = camera.streamUrl
    ? sanitizeHttpUrl(camera.streamUrl)
    : null;

  if (camera.streamUrl && camera.streamUrl.trim().length > 0 && !customStreamUrl) {
    return {
      snapshotUrl: null,
      customStreamUrl: null,
      error: 'L’adresse du flux doit commencer par http:// ou https://.',
    };
  }

  const host = sanitizeHostInput(camera.host);
  if (!host) {
    return {
      snapshotUrl: customStreamUrl,
      customStreamUrl,
      error: customStreamUrl
        ? null
        : 'Renseignez l’adresse IP locale de la caméra (ex. 192.168.1.64).',
    };
  }

  const port = sanitizePort(camera.port);
  const channel = sanitizeChannelCode(camera.channelCode);
  const scheme = preferHttps || port === 443 ? 'https' : 'http';
  const defaultPort = scheme === 'https' ? 443 : 80;
  const portSegment = port === defaultPort ? '' : `:${port}`;

  const snapshotUrl = sanitizeHttpUrl(
    `${scheme}://${host}${portSegment}/ISAPI/Streaming/channels/${channel}/picture`
  );

  return {
    snapshotUrl,
    customStreamUrl,
    error: snapshotUrl ? null : 'Adresse IP ou port invalide.',
  };
}

export function isMixedContentBlocked(
  pageProtocol: string,
  targetUrl: string
): boolean {
  try {
    const parsed = new URL(targetUrl);
    return pageProtocol === 'https:' && parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getScheduleLabel(schedule: CameraSchedule | undefined): string {
  switch (schedule) {
    case 'night':
      return 'Nuit (22h–06h)';
    case 'day':
      return 'Jour (06h–22h)';
    default:
      return '24h/24';
  }
}

export function getSensitivityLabel(
  sensitivity: CameraSensitivity | undefined
): string {
  switch (sensitivity) {
    case 'low':
      return 'Faible';
    case 'high':
      return 'Élevée';
    default:
      return 'Normale';
  }
}

export function getConnectionLabel(camera: CameraZone): string {
  switch (camera.connectionType) {
    case 'wifi_direct':
      return camera.host ? `Wi-Fi · ${camera.host}` : 'Wi-Fi à configurer';
    case 'bridge':
      return 'Relais automatique';
    default:
      return 'Mode téléphone';
  }
}

export function buildBridgeScriptSnippet(params: {
  endpointUrl: string;
  cameraHost: string;
  channelCode: string;
  cameraName: string;
  username: string;
}): string {
  const safeHost = sanitizeHostInput(params.cameraHost) || '192.168.1.64';
  const safeChannel = sanitizeChannelCode(params.channelCode);
  const safeUser = (params.username || 'admin').replace(/["'\\]/g, '');
  const safeName = (params.cameraName || 'Caméra entrée').replace(/["'\\]/g, '');
  const safeEndpoint =
    sanitizeHttpUrl(params.endpointUrl) || 'https://VOTRE-APP/api/bridge/frame';

  return `// bridge-hik.mjs — à lancer sur un PC/mini-boîtier sur le Wi-Fi de la caméra
// Variables à définir avant lancement :
//   CAM_PASS="mot_de_passe_camera" VIGIE_TOKEN="votre_token_secret" node bridge-hik.mjs
const CAM_URL = "http://${safeHost}/ISAPI/Streaming/channels/${safeChannel}/picture";
const CAM_USER = "${safeUser}";
const CAM_PASS = process.env.CAM_PASS || "";
const VIGIE_URL = "${safeEndpoint}";
const VIGIE_TOKEN = process.env.VIGIE_TOKEN || "";

async function sendSnapshot() {
  const auth = Buffer.from(\`\${CAM_USER}:\${CAM_PASS}\`).toString("base64");
  const imgRes = await fetch(CAM_URL, { headers: { Authorization: \`Basic \${auth}\` } });
  if (!imgRes.ok) throw new Error("Caméra HTTP " + imgRes.status);
  const buf = Buffer.from(await imgRes.arrayBuffer());
  const imageDataUrl = \`data:image/jpeg;base64,\${buf.toString("base64")}\`;
  await fetch(VIGIE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-vigie-token": VIGIE_TOKEN },
    body: JSON.stringify({ imageDataUrl, cameraName: "${safeName}" }),
  });
}

setInterval(() => sendSnapshot().catch(console.error), 15000);
sendSnapshot().catch(console.error);`;
}
