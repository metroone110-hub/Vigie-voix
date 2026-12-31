import crypto from 'node:crypto';
import type { SecurityAlert } from './types';

// In-memory ring buffer holding recent automatic snapshots received via /api/bridge/frame
const MAX_BRIDGE_EVENTS = 25;

declare global {
  var __vigieBridgeEvents: SecurityAlert[] | undefined;
}

function getStore(): SecurityAlert[] {
  if (!globalThis.__vigieBridgeEvents) {
    globalThis.__vigieBridgeEvents = [];
  }
  return globalThis.__vigieBridgeEvents;
}

export function isBridgeConfigured(): boolean {
  const token = process.env.VIGIE_BRIDGE_TOKEN;
  return typeof token === 'string' && token.trim().length >= 8;
}

export function verifyBridgeToken(candidate: string | null): boolean {
  const expected = process.env.VIGIE_BRIDGE_TOKEN?.trim() ?? '';
  if (expected.length < 8 || !candidate) return false;

  const expectedBuf = Buffer.from(expected, 'utf8');
  const candidateBuf = Buffer.from(candidate.trim(), 'utf8');
  if (expectedBuf.length !== candidateBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, candidateBuf);
}

export function pushBridgeEvent(alert: SecurityAlert): void {
  const store = getStore();
  store.unshift(alert);
  if (store.length > MAX_BRIDGE_EVENTS) {
    store.length = MAX_BRIDGE_EVENTS;
  }
}

export function listBridgeEvents(sinceIso?: string | null): SecurityAlert[] {
  const store = getStore();
  if (!sinceIso) return [...store];
  const sinceMs = new Date(sinceIso).getTime();
  if (Number.isNaN(sinceMs)) return [...store];
  return store.filter((evt) => new Date(evt.timestamp).getTime() > sinceMs);
}
