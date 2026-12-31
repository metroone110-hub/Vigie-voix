import { NextRequest, NextResponse } from 'next/server';
import { ai, hasServerGeminiKey } from '@/lib/gemini';
import { normalizeRiskLevel, splitDataUrl } from '@/lib/security-logic';
import type { AnalysisResult, MatchType } from '@/lib/types';

interface KnownPersonPayload {
  name: string;
  role: string;
  visualNotes: string;
  photoDataUrl?: string;
}

interface AnalyzeRequestBody {
  imageDataUrl?: string;
  cameraName?: string;
  customPrompt?: string;
  knownPeople?: KnownPersonPayload[];
}

const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    personDetected: {
      type: 'boolean',
      description: 'Vrai si au moins une personne ou silhouette humaine est visible.',
    },
    matchType: {
      type: 'string',
      description: 'known si la personne correspond à un proche connu, unknown si inconnue, none si personne n’est présent.',
    },
    matchedPersonName: {
      type: 'string',
      description: 'Nom exact du proche reconnu si matchType vaut known, sinon chaîne vide.',
    },
    summary: {
      type: 'string',
      description: 'Description factuelle courte et claire en français (1 à 2 phrases) de ce qui apparaît sur la caméra.',
    },
    suspiciousSigns: {
      type: 'array',
      items: { type: 'string' },
      description: 'Liste concise des éléments suspects ou notables observés (0 à 4 éléments).',
    },
    riskLevel: {
      type: 'string',
      description: 'normal, attention ou critique selon le risque réel observé.',
    },
    voiceMessage: {
      type: 'string',
      description: 'Message vocal court et naturel en français (12 à 25 mots max), pensé pour être lu immédiatement à voix haute sur un téléphone.',
    },
    recommendedAction: {
      type: 'string',
      description: 'Conseil pratique immédiat en une phrase courte en français.',
    },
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
  if (!hasServerGeminiKey()) {
    return NextResponse.json(
      {
        error:
          'Le service d’analyse n’est pas configuré. Vérifiez la clé dans les paramètres Secrets.',
      },
      { status: 503 }
    );
  }

  let body: AnalyzeRequestBody;
  try {
    body = (await req.json()) as AnalyzeRequestBody;
  } catch {
    return NextResponse.json(
      { error: 'Requête invalide.' },
      { status: 400 }
    );
  }

  const imageDataUrl = body.imageDataUrl ?? '';
  const parsedImage = splitDataUrl(imageDataUrl);
  if (!parsedImage) {
    return NextResponse.json(
      { error: 'Image caméra manquante ou format invalide.' },
      { status: 400 }
    );
  }

  if (parsedImage.base64.length > 8_000_000) {
    return NextResponse.json(
      { error: 'Image trop volumineuse. Réessayez avec une capture plus légère.' },
      { status: 413 }
    );
  }

  const cameraName =
    typeof body.cameraName === 'string' && body.cameraName.trim().length > 0
      ? body.cameraName.trim().slice(0, 80)
      : 'Caméra Hik-Connect';

  const knownPeople = Array.isArray(body.knownPeople)
    ? body.knownPeople.slice(0, 12)
    : [];

  const knownDirectoryLines =
    knownPeople.length > 0
      ? knownPeople
          .map(
            (p, idx) =>
              `${idx + 1}. ${p.name.slice(0, 60)} (${(p.role || 'Proche').slice(0, 40)}) : ${(p.visualNotes || 'Pas de notes visuelles').slice(0, 220)}`
          )
          .join('\n')
      : 'Aucun proche enregistré pour le moment.';

  const contentBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string }
  > = [];

  // Include up to 3 saved reference portraits so Gemini can compare directly
  let refCount = 0;
  for (const person of knownPeople) {
    if (refCount >= 3 || !person.photoDataUrl) continue;
    const refImg = splitDataUrl(person.photoDataUrl);
    if (refImg && refImg.base64.length < 2_500_000) {
      contentBlocks.push({
        type: 'text',
        text: `Photo de référence du proche connu "${person.name}" (${person.role || 'Proche'}) :`,
      });
      contentBlocks.push({
        type: 'image',
        mime_type: refImg.mimeType,
        data: refImg.base64,
      });
      refCount += 1;
    }
  }

  const customPrompt =
    typeof body.customPrompt === 'string' && body.customPrompt.trim().length > 0
      ? `\nConsigne spécifique pour cette caméra : ${body.customPrompt.trim().slice(0, 300)}`
      : '';

  contentBlocks.push({
    type: 'text',
    text: `Image actuelle provenant de la caméra "${cameraName}". Répertoire des proches connus :\n${knownDirectoryLines}${customPrompt}\n\nAnalyse cette image et réponds uniquement au format JSON demandé.`,
  });
  contentBlocks.push({
    type: 'image',
    mime_type: parsedImage.mimeType,
    data: parsedImage.base64,
  });

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Tu es Vigie Voix, un assistant de sécurité domestique francophone qui analyse les images de caméras Hik-Connect. Reste factuel, concis et prudent : ne prétends jamais reconnaître un visage avec certitude si la personne est floue, de dos ou cagoulée. Signale clairement les indices suspects (capuche ou visage masqué de nuit, observation insistante d’une serrure/portillon/vélo, escalade, effraction, colis abandonné, présence inhabituelle près d’une baie vitrée). Rédige un voiceMessage ultra clair en français naturel, directement lisible à voix haute.',
      input: contentBlocks,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: ANALYSIS_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'Aucune analyse retournée par le modèle. Réessayez.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const matchType = normalizeMatchType(parsed.matchType);
    const matchedNameRaw =
      typeof parsed.matchedPersonName === 'string'
        ? parsed.matchedPersonName.trim()
        : '';

    const result: AnalysisResult = {
      personDetected: Boolean(parsed.personDetected),
      matchType,
      matchedPersonName:
        matchType === 'known' && matchedNameRaw.length > 0
          ? matchedNameRaw
          : null,
      summary:
        typeof parsed.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim()
          : 'Analyse terminée.',
      suspiciousSigns: Array.isArray(parsed.suspiciousSigns)
        ? parsed.suspiciousSigns
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .slice(0, 5)
        : [],
      riskLevel: normalizeRiskLevel(parsed.riskLevel),
      voiceMessage:
        typeof parsed.voiceMessage === 'string' && parsed.voiceMessage.trim()
          ? parsed.voiceMessage.trim()
          : `Analyse terminée sur ${cameraName}.`,
      recommendedAction:
        typeof parsed.recommendedAction === 'string' && parsed.recommendedAction.trim()
          ? parsed.recommendedAction.trim()
          : 'Vérifier le direct dans Hik-Connect si nécessaire.',
    };

    return NextResponse.json({ analysis: result });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Erreur inattendue lors de l’analyse.';
    const lower = message.toLowerCase();

    if (lower.includes('403') || lower.includes('permission') || lower.includes('api_key')) {
      return NextResponse.json(
        {
          error:
            'Accès refusé par le service IA. Vérifiez votre clé dans Settings > Secrets.',
        },
        { status: 403 }
      );
    }
    if (lower.includes('429') || lower.includes('quota') || lower.includes('exhausted')) {
      return NextResponse.json(
        {
          error:
            'Limite de requêtes atteinte temporairement. Patientez quelques secondes avant de relancer.',
        },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { error: `Impossible d’analyser cette image : ${message}` },
      { status: 500 }
    );
  }
}
