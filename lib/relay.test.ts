import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGo2RtcUrls,
  buildGo2RtcYaml,
  buildHikvisionChannelCode,
  buildShortVoicePhrase,
  classifyRelayError,
  formatPersonLabel,
  formatVisitLine,
  groupVisitsByDay,
  isPrivateLanUrl,
  isPublicHttpsHost,
  normalizeRelayBaseUrl,
  slugifyStreamName,
} from './relay';
import type { VisitEvent } from './types';

test('normalizeRelayBaseUrl cleans URLs and defaults bare LAN IPs to http://', () => {
  assert.equal(normalizeRelayBaseUrl('cam.mondomaine.com/'), 'https://cam.mondomaine.com');
  assert.equal(normalizeRelayBaseUrl('https://cam.example.com///'), 'https://cam.example.com');
  assert.equal(normalizeRelayBaseUrl('192.168.1.50:1984/'), 'http://192.168.1.50:1984');
  assert.equal(normalizeRelayBaseUrl('javascript:alert(1)'), null);
  assert.equal(normalizeRelayBaseUrl('data:text/html,hi'), null);
  assert.equal(normalizeRelayBaseUrl(''), null);
  assert.equal(isPrivateLanUrl('http://192.168.1.50:1984'), true);
  assert.equal(isPrivateLanUrl('https://cam.example.com'), false);
});

test('buildGo2RtcUrls constructs snapshot, HLS, MSE, MP4, and stream HTML endpoints', () => {
  const urls = buildGo2RtcUrls('https://cam.example.com/', 'portail');
  assert.deepEqual(urls, {
    baseUrl: 'https://cam.example.com',
    snapshotUrl: 'https://cam.example.com/api/frame.jpeg?src=portail',
    hlsUrl: 'https://cam.example.com/api/stream.m3u8?src=portail',
    mseWsUrl: 'wss://cam.example.com/api/ws?src=portail',
    mp4Url: 'https://cam.example.com/api/stream.mp4?src=portail',
    streamHtmlUrl: 'https://cam.example.com/stream.html?src=portail',
  });
});

test('isPublicHttpsHost allows public HTTPS domains and blocks private/local hosts', () => {
  assert.equal(isPublicHttpsHost('https://cam.example.com'), true);
  assert.equal(isPublicHttpsHost('http://cam.example.com'), false);
  assert.equal(isPublicHttpsHost('https://localhost:1984'), false);
  assert.equal(isPublicHttpsHost('https://127.0.0.1'), false);
  assert.equal(isPublicHttpsHost('https://192.168.1.64'), false);
  assert.equal(isPublicHttpsHost('https://10.0.0.2'), false);
  assert.equal(isPublicHttpsHost('https://172.16.0.5'), false);
  assert.equal(isPublicHttpsHost('https://169.254.169.254'), false);
  assert.equal(isPublicHttpsHost('https://cam.local'), false);
});

test('classifyRelayError maps failures strictly to exact French labels', () => {
  assert.equal(classifyRelayError({ networkError: true }), 'Relais éteint');
  assert.equal(classifyRelayError({ status: 502 }), 'Relais éteint');
  assert.equal(classifyRelayError({ status: 401 }), 'Mot de passe refusé');
  assert.equal(classifyRelayError({ bodyText: 'RTSP 401 Unauthorized' }), 'Mot de passe refusé');
  assert.equal(classifyRelayError({ status: 404 }), 'Caméra introuvable');
});

test('formatVisitLine and buildShortVoicePhrase keep output crisp and concise', () => {
  assert.equal(
    formatVisitLine({
      personName: 'Sophie',
      matchType: 'known',
      timestamp: '2026-12-31T11:05:00.000Z',
    }).startsWith('Sophie, '),
    true
  );
  assert.equal(
    formatVisitLine({
      personName: null,
      matchType: 'unknown',
      timestamp: '2026-12-31T11:05:00.000Z',
    }).startsWith('Inconnu, '),
    true
  );
  assert.equal(formatPersonLabel('Sophie', 'known', 'normal'), 'Sophie');
  assert.equal(formatPersonLabel(null, 'unknown', 'critique'), 'Alerte');
  assert.equal(
    buildShortVoicePhrase({
      personName: 'Sophie',
      matchType: 'known',
      riskLevel: 'normal',
      cameraName: 'Portail',
    }),
    'Sophie est devant Portail.'
  );
  assert.equal(
    buildShortVoicePhrase({
      personName: null,
      matchType: 'unknown',
      riskLevel: 'attention',
      cameraName: 'Portail',
    }),
    'Inconnu devant Portail.'
  );
});

test('groupVisitsByDay orders newest first and groups by day', () => {
  const now = new Date('2026-12-31T15:00:00.000Z');
  const visits: VisitEvent[] = [
    {
      id: '1',
      cameraId: 'c1',
      cameraName: 'Portail',
      imageUrl: '',
      timestamp: '2026-12-31T11:05:00.000Z',
      personName: 'Sophie',
      matchType: 'known',
      riskLevel: 'normal',
      voicePhrase: 'Sophie est devant Portail.',
    },
    {
      id: '2',
      cameraId: 'c1',
      cameraName: 'Portail',
      imageUrl: '',
      timestamp: '2026-12-30T18:20:00.000Z',
      personName: null,
      matchType: 'unknown',
      riskLevel: 'attention',
      voicePhrase: 'Inconnu devant Portail.',
    },
  ];
  const grouped = groupVisitsByDay(visits, now);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].label, "Aujourd'hui");
  assert.equal(grouped[1].label, 'Hier');
});

test('buildGo2RtcYaml builds exact Hikvision RTSP stream with NVR/DVR channel numbers', () => {
  assert.equal(slugifyStreamName('Portail entrée'), 'portail_entree');
  assert.equal(buildHikvisionChannelCode(1, '102'), '102');
  assert.equal(buildHikvisionChannelCode(2, '101'), '201');
  assert.equal(buildHikvisionChannelCode(3, '102'), '302');
  const yaml = buildGo2RtcYaml('Bureau', '102', 2);
  assert.ok(yaml.includes('rtsp://admin:MOT_DE_PASSE@IP_CAMERA:554/Streaming/Channels/202'));
  assert.ok(!yaml.includes('Hik-Connect'));
});
