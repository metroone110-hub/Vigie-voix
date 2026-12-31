import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBridgeScriptSnippet,
  buildCameraUrls,
  getConnectionLabel,
  getScheduleLabel,
  getSensitivityLabel,
  isMixedContentBlocked,
  sanitizeChannelCode,
  sanitizeHostInput,
  sanitizeHttpUrl,
  sanitizePort,
} from './camera-url';

test('sanitizeHttpUrl accepts only http and https URLs', () => {
  assert.equal(sanitizeHttpUrl('http://192.168.1.64/video'), 'http://192.168.1.64/video');
  assert.equal(sanitizeHttpUrl('https://cam.example.com/snap.jpg'), 'https://cam.example.com/snap.jpg');
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeHttpUrl('data:text/html,<script>'), null);
  assert.equal(sanitizeHttpUrl('not-a-url'), null);
});

test('sanitizeHostInput, sanitizePort, and sanitizeChannelCode clean invalid values', () => {
  assert.equal(sanitizeHostInput('http://192.168.1.64/ISAPI'), '192.168.1.64');
  assert.equal(sanitizePort(8080), 8080);
  assert.equal(sanitizePort(99999), 80);
  assert.equal(sanitizePort('abc'), 80);
  assert.equal(sanitizeChannelCode('201'), '201');
  assert.equal(sanitizeChannelCode('ch-301!'), '301');
});

test('buildCameraUrls generates standard Hikvision snapshot URL safely', () => {
  const result = buildCameraUrls({
    host: '192.168.1.64',
    port: 80,
    channelCode: '101',
  });
  assert.equal(
    result.snapshotUrl,
    'http://192.168.1.64/ISAPI/Streaming/channels/101/picture'
  );
  assert.equal(result.error, null);

  const customPort = buildCameraUrls({
    host: '192.168.1.64',
    port: 8080,
    channelCode: '201',
  });
  assert.equal(
    customPort.snapshotUrl,
    'http://192.168.1.64:8080/ISAPI/Streaming/channels/201/picture'
  );

  const badStream = buildCameraUrls({
    streamUrl: 'javascript:alert(1)',
  });
  assert.equal(badStream.snapshotUrl, null);
  assert.ok(badStream.error);
});

test('isMixedContentBlocked flags http targets on https pages', () => {
  assert.equal(isMixedContentBlocked('https:', 'http://192.168.1.64/snap.jpg'), true);
  assert.equal(isMixedContentBlocked('https:', 'https://cam.local/snap.jpg'), false);
  assert.equal(isMixedContentBlocked('http:', 'http://192.168.1.64/snap.jpg'), false);
});

test('camera labels and bridge snippet format cleanly without hardcoding passwords', () => {
  assert.equal(getScheduleLabel('night'), 'Nuit (22h–06h)');
  assert.equal(getSensitivityLabel('high'), 'Élevée');
  assert.equal(
    getConnectionLabel({
      id: '1',
      name: 'Portail',
      locationHint: '',
      hikChannel: '1',
      connectionType: 'wifi_direct',
      host: '192.168.1.50',
    }),
    'Wi-Fi · 192.168.1.50'
  );

  const snippet = buildBridgeScriptSnippet({
    endpointUrl: 'https://example.com/api/bridge/frame',
    cameraHost: '192.168.1.64',
    channelCode: '101',
    cameraName: 'Portail',
    username: 'admin',
  });
  assert.ok(snippet.includes('process.env.CAM_PASS'));
  assert.ok(snippet.includes('http://192.168.1.64/ISAPI/Streaming/channels/101/picture'));
  assert.ok(snippet.includes('x-vigie-token'));
});
