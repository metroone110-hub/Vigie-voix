import { NextRequest, NextResponse } from 'next/server';
import { ai, hasServerGeminiKey } from '@/lib/gemini';
import { normalizeRiskLevel, splitDataUrl } from '@/lib/security-logic';
import { buildShortVoicePhrase } from '@/lib/relay';
import type { MatchType } from '@/lib/types';

interface KnownPersonPayload {
  name: string;
  photoDataUrl?: string;
}

interface AnalyzeRequestBody {
  imageDataUrl?: string;
  cameraName?: string;
  knownPeople?: KnownPersonPayload[];
}

const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    personDetected: { type: 'boolean' },
    matchType: {
      type: 'string',
      description: 'known si proche reconnu, unknown si personne inconnue, none si personne absent.',
    },
    matchedPersonName: {
      type: 'string',
      description: 'Prénom exact du proche reconnu si matchType vaut known, sinon chaîne vide.',
    },
    riskLevel: {
      type: 'string',
      description: 'normal, attention ou critique.',
    },
    voicePhrase: {
      type: 'string',
      description: 'Phrase très courte en français (4 à 8 mots max), ex. "Sophie est à la porte." ou "Inconnu devant Portail."',
    },
  },
  required: [
    'personDetected',
    'matchType',
    'matchedPersonName',
    'riskLevel',
    'voicePhrase',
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
  if (!hasServerGeminiKey()) {
    return NextResponse.json(
      { error: 'Service IA non configuré.' },
      { status: 503 }
    );
  }

  let body: AnalyzeRequestBody;
  try {
    body = (await req.json()) as AnalyzeRequestBody;
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }

  const parsedImage = splitDataUrl(body.imageDataUrl ?? '');
  if (!parsedImage) {
    return NextResponse.json({ error: 'Image invalide.' }, { status: 400 });
  }

  if (parsedImage.base64.length > 7_000_000) {
    return NextResponse.json({ error: 'Image trop lourde.' }, { status: 413 });
  }

  const cameraName =
    typeof body.cameraName === 'string' && body.cameraName.trim()
      ? body.cameraName.trim().slice(0, 60)
      : 'la porte';

  const knownPeople = Array.isArray(body.knownPeople)
    ? body.knownPeople.slice(0, 10)
    : [];

  const blocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string }
  > = [];

  let refCount = 0;
  for (const person of knownPeople) {
    if (refCount >= 4 || !person.photoDataUrl) continue;
    const refImg = splitDataUrl(person.photoDataUrl);
    if (refImg && refImg.base64.length < 2_500_000) {
      blocks.push({
        type: 'text',
        text: `Proche : ${person.name.slice(0, 40)}`,
      });
      blocks.push({
        type: 'image',
        mime_type: refImg.mimeType,
        data: refImg.base64,
      });
      refCount += 1;
    }
  }

  const namesList =
    knownPeople.length > 0
      ? knownPeople.map((p) => p.name.slice(0, 40)).join(', ')
      : 'aucun';

  blocks.push({
    type: 'text',
    text: `Caméra : "${cameraName}". Proches enregistrés : ${namesList}. Identifie qui est présent sur l'image suivante. Réponds uniquement en JSON.`,
  });
  blocks.push({
    type: 'image',
    mime_type: parsedImage.mimeType,
    data: parsedImage.base64,
  });

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Identifie brièvement qui est sur la caméra. Sois prudent : ne nomme un proche que si la photo correspond clairement. Réponds avec une voicePhrase ultra courte (ex. "Sophie est à la porte." ou "Inconnu devant Portail." ou "Alerte devant Cour."). Jamais de récit long.',
      input: blocks,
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
      return NextResponse.json({ error: 'Analyse vide.' }, { status: 502 });
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const matchType = normalizeMatchType(parsed.matchType);
    const riskLevel = normalizeRiskLevel(parsed.riskLevel);
    const personNameRaw =
      typeof parsed.matchedPersonName === 'string'
        ? parsed.matchedPersonName.trim()
        : '';
    const personName =
      matchType === 'known' && personNameRaw ? personNameRaw : null;

    const modelPhrase =
      typeof parsed.voicePhrase === 'string' ? parsed.voicePhrase.trim() : '';

    const voicePhrase =
      modelPhrase.length > 0 && modelPhrase.length <= 72
        ? modelPhrase
        : buildShortVoicePhrase({
            personName,
            matchType,
            riskLevel,
            cameraName,
          });

    return NextResponse.json({
      analysis: {
        personDetected: Boolean(parsed.personDetected),
        matchType,
        personName,
        riskLevel,
        voicePhrase,
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erreur analyse.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
