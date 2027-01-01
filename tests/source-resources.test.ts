import { expect, test } from 'vitest';
import { findSourceResource } from '../packages/chrome-extension/src/source-resources.js';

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
