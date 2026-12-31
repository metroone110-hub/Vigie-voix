import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVoiceScript,
  computeMotionScore,
  countAlertsByCategory,
  filterAlerts,
  getMatchLabel,
  getRiskLabel,
  normalizeRiskLevel,
  shouldTriggerAutoAnalysis,
  splitDataUrl,
} from './security-logic';
import type { SecurityAlert } from './types';

const sampleAlerts: SecurityAlert[] = [
  {
    id: 'a1',
    cameraId: 'cam-1',
    cameraName: 'Portail entrée',
    imageUrl: '/images/cam-portail.jpg',
    timestamp: '2026-12-29T10:00:00.000Z',
    sourceLabel: 'Import Hik-Connect',
    reviewed: false,
    personDetected: true,
    matchType: 'unknown',
    matchedPersonName: null,
    summary: 'Un livreur attend devant le portail avec un colis.',
    suspiciousSigns: [],
    riskLevel: 'attention',
    voiceMessage: 'Un livreur est au portail avec un colis.',
    recommendedAction: 'Vérifier sur l’interphone.',
  },
  {
    id: 'a2',
    cameraId: 'cam-2',
    cameraName: 'Cour arrière',
    imageUrl: '/images/cam-cour.jpg',
    timestamp: '2026-12-29T11:30:00.000Z',
    sourceLabel: 'Caméra sentinelle',
    reviewed: false,
    personDetected: true,
    matchType: 'unknown',
    matchedPersonName: null,
    summary: 'Silhouette à capuche longeant la clôture près du vélo.',
    suspiciousSigns: ['Présence nocturne', 'Proximité du vélo'],
    riskLevel: 'critique',
    voiceMessage: 'Individu inconnu dans la cour arrière.',
    recommendedAction: 'Allumer le projecteur extérieur.',
  },
  {
    id: 'a3',
    cameraId: 'cam-3',
    cameraName: 'Porche principal',
    imageUrl: '/images/cam-entree.jpg',
    timestamp: '2026-12-29T08:15:00.000Z',
    sourceLabel: 'Import Hik-Connect',
    reviewed: true,
    personDetected: true,
    matchType: 'known',
    matchedPersonName: 'Sophie',
    summary: 'Sophie rentre avec deux sacs de courses.',
    suspiciousSigns: [],
    riskLevel: 'normal',
    voiceMessage: 'Sophie est arrivée devant la porte.',
    recommendedAction: 'Aucune action requise.',
  },
];

test('normalizeRiskLevel maps French and English variants accurately', () => {
  assert.equal(normalizeRiskLevel('normal'), 'normal');
  assert.equal(normalizeRiskLevel('FAIBLE'), 'normal');
  assert.equal(normalizeRiskLevel('critique'), 'critique');
  assert.equal(normalizeRiskLevel('urgent'), 'critique');
  assert.equal(normalizeRiskLevel('élevé'), 'critique');
  assert.equal(normalizeRiskLevel('attention'), 'attention');
  assert.equal(normalizeRiskLevel('inconnu'), 'attention');
});

test('getRiskLabel and getMatchLabel produce clear French labels', () => {
  assert.equal(getRiskLabel('normal'), 'Rien de suspect');
  assert.equal(getRiskLabel('attention'), 'À vérifier');
  assert.equal(getRiskLabel('critique'), 'Alerte critique');
  assert.equal(getMatchLabel('known', 'Sophie'), 'Proche reconnu : Sophie');
  assert.equal(getMatchLabel('unknown', null), 'Personne inconnue');
  assert.equal(getMatchLabel('none', null), 'Aucune personne détectée');
});

test('buildVoiceScript prefixes camera zone when missing and avoids duplicating it', () => {
  const prefixed = buildVoiceScript('Cour arrière', {
    riskLevel: 'critique',
    voiceMessage: 'Une personne longe le mur.',
    matchType: 'unknown',
    matchedPersonName: null,
    summary: 'Mouvement détecté.',
  });
  assert.equal(prefixed, 'Alerte sur Cour arrière. Une personne longe le mur.');

  const noDuplicate = buildVoiceScript('Portail entrée', {
    riskLevel: 'normal',
    voiceMessage: 'C’est calme devant le Portail entrée.',
    matchType: 'none',
    matchedPersonName: null,
    summary: 'Rien à signaler.',
  });
  assert.equal(noDuplicate, 'C’est calme devant le Portail entrée.');
});

test('filterAlerts sorts newest first and filters by category and search query', () => {
  const allSorted = filterAlerts(sampleAlerts, 'all', '');
  assert.deepEqual(
    allSorted.map((a) => a.id),
    ['a2', 'a1', 'a3']
  );

  const suspects = filterAlerts(sampleAlerts, 'suspect', '');
  assert.deepEqual(
    suspects.map((a) => a.id),
    ['a2', 'a1']
  );

  const known = filterAlerts(sampleAlerts, 'known', '');
  assert.deepEqual(
    known.map((a) => a.id),
    ['a3']
  );

  const searched = filterAlerts(sampleAlerts, 'all', 'livreur');
  assert.deepEqual(
    searched.map((a) => a.id),
    ['a1']
  );
});

test('countAlertsByCategory aggregates totals accurately', () => {
  assert.deepEqual(countAlertsByCategory(sampleAlerts), {
    total: 3,
    suspect: 2,
    unknown: 2,
    known: 1,
  });
});

test('computeMotionScore measures changed pixel percentage accurately', () => {
  const prev = new Uint8ClampedArray([
    10, 10, 10, 255,
    100, 100, 100, 255,
    50, 50, 50, 255,
    200, 200, 200, 255,
  ]);
  const next = new Uint8ClampedArray([
    12, 12, 12, 255,
    200, 200, 200, 255,
    50, 50, 50, 255,
    20, 20, 20, 255,
  ]);
  assert.equal(computeMotionScore(prev, next, 24), 50);
  assert.equal(computeMotionScore(prev, prev, 24), 0);
});

test('shouldTriggerAutoAnalysis respects busy state, cooldown, and sensitivity', () => {
  assert.equal(
    shouldTriggerAutoAnalysis({
      motionScore: 30,
      thresholdPercent: 8,
      lastRunMs: 0,
      nowMs: 12000,
      intervalSeconds: 10,
      isBusy: false,
    }),
    true
  );

  assert.equal(
    shouldTriggerAutoAnalysis({
      motionScore: 30,
      thresholdPercent: 8,
      lastRunMs: 5000,
      nowMs: 12000,
      intervalSeconds: 10,
      isBusy: false,
    }),
    false
  );

  assert.equal(
    shouldTriggerAutoAnalysis({
      motionScore: 3,
      thresholdPercent: 8,
      lastRunMs: 0,
      nowMs: 20000,
      intervalSeconds: 10,
      isBusy: false,
    }),
    false
  );

  assert.equal(
    shouldTriggerAutoAnalysis({
      motionScore: 40,
      thresholdPercent: 8,
      lastRunMs: 0,
      nowMs: 20000,
      intervalSeconds: 10,
      isBusy: true,
    }),
    false
  );
});

test('splitDataUrl extracts sanitized MIME type and base64 payload', () => {
  const parsed = splitDataUrl('data:image/jpg;base64,YWJjMTIz');
  assert.deepEqual(parsed, {
    mimeType: 'image/jpeg',
    base64: 'YWJjMTIz',
  });
  assert.equal(splitDataUrl('invalid-string'), null);
});
