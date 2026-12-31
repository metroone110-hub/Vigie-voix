import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRiskLevel,
  sanitizeImageMimeType,
  splitDataUrl,
} from './security-logic';

test('normalizeRiskLevel maps French and English variants accurately', () => {
  assert.equal(normalizeRiskLevel('normal'), 'normal');
  assert.equal(normalizeRiskLevel('FAIBLE'), 'normal');
  assert.equal(normalizeRiskLevel('low'), 'normal');
  assert.equal(normalizeRiskLevel('critique'), 'critique');
  assert.equal(normalizeRiskLevel('urgent'), 'critique');
  assert.equal(normalizeRiskLevel('élevé'), 'critique');
  assert.equal(normalizeRiskLevel('attention'), 'attention');
  assert.equal(normalizeRiskLevel('inconnu'), 'attention');
  assert.equal(normalizeRiskLevel(undefined), 'attention');
});

test('sanitizeImageMimeType handles image/jpg and unknown MIME safely', () => {
  assert.equal(sanitizeImageMimeType('image/jpg'), 'image/jpeg');
  assert.equal(sanitizeImageMimeType('IMAGE/PNG'), 'image/png');
  assert.equal(sanitizeImageMimeType('image/webp'), 'image/webp');
  assert.equal(sanitizeImageMimeType('text/html'), 'image/jpeg');
  assert.equal(sanitizeImageMimeType(undefined), 'image/jpeg');
});

test('splitDataUrl extracts sanitized MIME type and base64 payload', () => {
  const parsed = splitDataUrl('data:image/jpg;base64,YWJj\nMTIz');
  assert.deepEqual(parsed, {
    mimeType: 'image/jpeg',
    base64: 'YWJj\nMTIz',
  });
  assert.equal(splitDataUrl('invalid-string'), null);
});
