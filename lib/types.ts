export type RiskLevel = 'normal' | 'attention' | 'critique';

export type MatchType = 'known' | 'unknown' | 'none';

export type AppTab = 'cameras' | 'monitor' | 'journal' | 'people' | 'guide';

export type SourceMode = 'import' | 'camera' | 'screen' | 'wifi' | 'samples';

export type CameraConnectionType = 'phone' | 'wifi_direct' | 'bridge';

export type CameraSchedule = 'always' | 'night' | 'day';

export type CameraSensitivity = 'low' | 'normal' | 'high';

export type GeminiVoiceName = 'Kore' | 'Charon' | 'Puck' | 'Fenrir' | 'Zephyr';

export type VoiceEngineMode = 'ai' | 'browser';

export type AlertFilter = 'all' | 'suspect' | 'unknown' | 'known';

export interface CameraZone {
  id: string;
  name: string;
  locationHint: string;
  hikChannel: string;
  connectionType?: CameraConnectionType;
  wifiNetworkName?: string;
  host?: string;
  port?: number;
  channelCode?: string;
  username?: string;
  streamUrl?: string;
  armed?: boolean;
  schedule?: CameraSchedule;
  sensitivity?: CameraSensitivity;
  voiceOnPersonOnly?: boolean;
  customPrompt?: string;
  previewImageUrl?: string;
}

export interface KnownPerson {
  id: string;
  name: string;
  role: string;
  visualNotes: string;
  photoDataUrl?: string;
  createdAt: string;
}

export interface AnalysisResult {
  personDetected: boolean;
  matchType: MatchType;
  matchedPersonName: string | null;
  summary: string;
  suspiciousSigns: string[];
  riskLevel: RiskLevel;
  voiceMessage: string;
  recommendedAction: string;
}

export interface SecurityAlert extends AnalysisResult {
  id: string;
  cameraId: string;
  cameraName: string;
  imageUrl: string;
  timestamp: string;
  sourceLabel: string;
  reviewed: boolean;
}

export interface VoiceSettings {
  autoSpeak: boolean;
  engine: VoiceEngineMode;
  voiceName: GeminiVoiceName;
  muted: boolean;
  onlyAlertOnRisk: boolean;
  intervalSeconds: number;
  motionSensitivity: number;
}

export interface SampleScene {
  id: string;
  cameraId: string;
  cameraName: string;
  title: string;
  context: string;
  imageUrl: string;
}
