import { NextRequest, NextResponse } from 'next/server';
import { ai, hasServerGeminiKey } from '@/lib/gemini';
import {
  isBridgeConfigured,
  pushBridgeEvent,
  verifyBridgeToken,
} from '@/lib/bridge-store';
import {
  buildVoiceScript,
  normalizeRiskLevel,
  splitDataUrl,
} from '@/lib/security-logic';
import type { MatchType, SecurityAlert } from '@/lib/types';

interface BridgeFrameBody {
  imageDataUrl?: string;
  cameraId?: string;
  cameraName?: string;
  customPrompt?: string;
}

const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    personDetected: { type: 'boolean' },
    matchType: { type: 'string' },
    matchedPersonName: { type: 'string' },
    summary: { type: 'string' },
    suspiciousSigns: { type: 'array', items: { type: 'string' } },
    riskLevel: { type: 'string' },
    voiceMessage: { type: 'string' },
    recommendedAction: { type: 'string' },
  },
  required: [
    'personDetected',
    'matchType',
    'matchedPersonName',
    'summary',
    'suspiciousSigns',
    'riskLevel',
    'voiceMessage',
    'recommendedAction',
  ],
};

function normalizeMatchType(raw: unknown): MatchType {
  if (typeof raw !== 'string') return 'none';
  const v = raw.trim().toLowerCase();
  if (v === 'known') return 'known';
  if (v === 'unknown') return 'unknown';
  return 'none';
}

export async function POST(req: NextRequest) {
  if (!isBridgeConfigured()) {
    return NextResponse.json(
      {
        error:
          'Réception automatique non activée : ajoutez VIGIE_BRIDGE_TOKEN (min. 8 caractères) dans Settings > Secrets.',
      },
      { status: 503 }
    );
  }

  const token = req.headers.get('x-vigie-token');
  if (!verifyBridgeToken(token)) {
    return NextResponse.json(
      { error: 'Jeton du relais invalide ou manquant.' },
      { status: 401 }
    );
  }

  if (!hasServerGeminiKey()) {
    return NextResponse.json(
      { error: 'Service IA indisponible sur le serveur.' },
      { status: 503 }
    );
  }

  let body: BridgeFrameBody;
  try {
    body = (await req.json()) as BridgeFrameBody;
  } catch {
    return NextResponse.json({ error: 'Corps JSON invalide.' }, { status: 400 });
  }

  const parsedImage = splitDataUrl(body.imageDataUrl ?? '');
  if (!parsedImage) {
    return NextResponse.json(
      { error: 'Image base64 manquante ou format non pris en charge.' },
      { status: 400 }
    );
  }

  if (parsedImage.base64.length > 6_000_000) {
    return NextResponse.json(
      { error: 'Image trop volumineuse (max 4,5 Mo).' },
      { status: 413 }
    );
  }

  const cameraName =
    typeof body.cameraName === 'string' && body.cameraName.trim().length > 0
      ? body.cameraName.trim().slice(0, 80)
      : 'Caméra relais';

  const cameraId =
    typeof body.cameraId === 'string' && body.cameraId.trim().length > 0
      ? body.cameraId.trim().slice(0, 64)
      : 'bridge-camera';

  const customPrompt =
    typeof body.customPrompt === 'string' && body.customPrompt.trim().length > 0
      ? `\nConsigne spécifique : ${body.customPrompt.trim().slice(0, 250)}`
      : '';

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Tu es Vigie Voix, un assistant de sécurité domestique francophone. Analyse cette image reçue automatiquement depuis une caméra Hikvision. Reste factuel, concis et produis un voiceMessage prêt à être lu à voix haute sur téléphone.',
      input: [
        {
          type: 'text',
          text: `Image reçue automatiquement de la caméra "${cameraName}".${customPrompt}\nRéponds uniquement en JSON.`,
        },
        {
          type: 'image',
          mime_type: parsedImage.mimeType,
          data: parsedImage.base64,
        },
      ],
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: ANALYSIS_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'Aucune analyse retournée par le modèle.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const riskLevel = normalizeRiskLevel(parsed.riskLevel);
    const matchType = normalizeMatchType(parsed.matchType);
    const matchedNameRaw =
      typeof parsed.matchedPersonName === 'string'
        ? parsed.matchedPersonName.trim()
        : '';

    const summary =
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : 'Analyse automatique terminée.';

    const voiceRaw =
      typeof parsed.voiceMessage === 'string' ? parsed.voiceMessage.trim() : '';

    const alert: SecurityAlert = {
      id: `bridge-${Date.now()}`,
      cameraId,
      cameraName,
      imageUrl: `data:${parsedImage.mimeType};base64,${parsedImage.base64}`,
      timestamp: new Date().toISOString(),
      sourceLabel: 'Relais automatique',
      reviewed: false,
      personDetected: Boolean(parsed.personDetected),
      matchType,
      matchedPersonName:
        matchType === 'known' && matchedNameRaw.length > 0
          ? matchedNameRaw
          : null,
      summary,
      suspiciousSigns: Array.isArray(parsed.suspiciousSigns)
        ? parsed.suspiciousSigns
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .slice(0, 5)
        : [],
      riskLevel,
      voiceMessage: buildVoiceScript(cameraName, {
        riskLevel,
        voiceMessage: voiceRaw,
        matchType,
        matchedPersonName: matchedNameRaw || null,
        summary,
      }),
      recommendedAction:
        typeof parsed.recommendedAction === 'string' &&
        parsed.recommendedAction.trim()
          ? parsed.recommendedAction.trim()
          : 'Vérifier le direct de la caméra.',
    };

    pushBridgeEvent(alert);

    return NextResponse.json({ alert }, { status: 201 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Erreur pendant l’analyse.';
    return NextResponse.json(
      { error: `Analyse du relais impossible : ${message}` },
      { status: 500 }
    );
  }
}
