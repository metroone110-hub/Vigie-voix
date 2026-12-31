export type AppTab = 'cameras' | 'history' | 'people';

export type StreamQuality = '102' | '101';

export type MatchType = 'known' | 'unknown' | 'none';

export type RiskLevel = 'normal' | 'attention' | 'critique';

export type CameraStatus = 'ok' | 'alert' | 'offline';

export type GeminiVoiceName = 'Kore' | 'Charon' | 'Puck' | 'Fenrir' | 'Zephyr';

export interface CameraConfig {
  id: string;
  name: string;
  relayUrl: string;
  streamName: string;
  quality: StreamQuality;
  connectionMode?: 'local' | 'remote';
  channelNumber?: number;
  voiceEnabled: boolean;
  status: CameraStatus;
  lastSnapshotUrl?: string;
  lastVisitAt?: string;
  lastPersonLabel?: string;
}

export interface VisitEvent {
  id: string;
  cameraId: string;
  cameraName: string;
  imageUrl: string;
  timestamp: string;
  personName: string | null;
  matchType: MatchType;
  riskLevel: RiskLevel;
  voicePhrase: string;
}

export interface KnownPerson {
  id: string;
  name: string;
  photoDataUrl?: string;
  createdAt: string;
}

export interface RelayCheckResponse {
  ok: boolean;
  errorMessage?: 'Relais éteint' | 'Mot de passe refusé' | 'Caméra introuvable';
  snapshotDataUrl?: string;
}
