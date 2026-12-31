import { NextRequest, NextResponse } from 'next/server';
import { audioAi, hasServerGeminiKey } from '@/lib/gemini';
import { normalizeRiskLevel } from '@/lib/security-logic';
import type { GeminiVoiceName } from '@/lib/types';

const ALLOWED_VOICES: ReadonlySet<GeminiVoiceName> = new Set([
  'Kore',
  'Charon',
  'Puck',
  'Fenrir',
  'Zephyr',
]);

interface SpeakRequestBody {
  text?: string;
  voice?: string;
  urgency?: string;
}

export async function POST(req: NextRequest) {
  if (!hasServerGeminiKey()) {
    return NextResponse.json(
      {
        error:
          'Synthèse vocale IA indisponible : vérifiez la clé dans Settings > Secrets.',
      },
      { status: 503 }
    );
  }

  let body: SpeakRequestBody;
  try {
    body = (await req.json()) as SpeakRequestBody;
  } catch {
    return NextResponse.json({ error: 'Requête audio invalide.' }, { status: 400 });
  }

  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 500) : '';
  if (!text) {
    return NextResponse.json(
      { error: 'Aucun texte à prononcer.' },
      { status: 400 }
    );
  }

  const rawVoice = typeof body.voice === 'string' ? body.voice.trim() : 'Kore';
  const voice: GeminiVoiceName = ALLOWED_VOICES.has(rawVoice as GeminiVoiceName)
    ? (rawVoice as GeminiVoiceName)
    : 'Kore';

  const urgency = normalizeRiskLevel(body.urgency);
  const style =
    urgency === 'critique'
      ? 'Voix urgente, claire, directe et posée pour une alerte de sécurité domestique en français'
      : urgency === 'attention'
        ? 'Voix attentive, calme et nette pour signaler un mouvement inhabituel en français'
        : 'Voix naturelle, rassurante et claire pour informer calmement en français';

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'fr-FR',
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      return NextResponse.json(
        { error: 'Aucun audio retourné par la voix IA.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Erreur de synthèse vocale.';
    return NextResponse.json(
      { error: `Synthèse vocale indisponible : ${message}` },
      { status: 500 }
    );
  }
}
