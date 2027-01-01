import { expect, test } from 'vitest';
import {
  findSourceResource,
  mapFrames,
  sourceFrames,
  location,
  internal,
} from '../packages/chrome-extension/src/source-resources.js';

test('prefers an exact source URL before a same-path resource with another query', () => {
  const resources = [
    { url: 'https://dev.example.test/chunk.js?v=1' },
    { url: 'https://dev.example.test/chunk.js?v=2' },
  ];

  expect(findSourceResource('https://dev.example.test/chunk.js?v=2', resources)).toBe(
    resources[1],
  );
});

test('falls back to matching origin and pathname when the exact URL is unavailable', () => {
  const resources = [{ url: 'https://dev.example.test/chunk.js?v=1' }];

  expect(findSourceResource('https://dev.example.test/chunk.js?v=2', resources)).toBe(
    resources[0],
  );
});

test('maps generated frames with inline or previously loaded maps and keeps the raw fallback', async () => {
  const url = 'https://dev.test/app.js';
  const frames = sourceFrames(
    'Error\n    at x (' + url + ':1:1)\n    at q (chrome-extension://id/page.js:1:2)',
  );
  const map = JSON.stringify({
    version: 3,
    sources: ['./UserStore.ts'],
    names: ['setPayload'],
    mappings: 'AAAAA',
  });
  const file = (url: string, text: string) => ({
    url,
    getContent: (cb: (text: string, encoding: string) => void) => cb(text, ''),
  });
  for (const ref of ['app.js.map', 'data:application/json;base64,' + btoa(map)]) {
    const result = await mapFrames(frames, [
      file(url, '//# sourceMappingURL=' + ref),
      file(url + '.map', map),
    ]);
    expect(result[0].name).toBe('setPayload');
    expect(location(result[0])).toBe('UserStore.ts:1:1');
    expect(internal(result[1])).toBe(true);
  }
  expect(await mapFrames(frames, [file(url, '//# sourceMappingURL=unknown.map')])).toEqual(
    frames,
  );
  expect(
    await mapFrames(frames, [file(url, '//# sourceMappingURL=data:application/json,broken')]),
  ).toEqual(frames);
});
