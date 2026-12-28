import { expect, test, vi } from 'vitest';
import { verifyNpm } from '../scripts/verify-npm.mjs';

function actions() {
  return {
    getIDToken: vi.fn(async () => 'github-id'),
    info: vi.fn(),
    setFailed: vi.fn(),
    setOutput: vi.fn(),
    warning: vi.fn(),
    summary: { addRaw: vi.fn().mockReturnThis(), write: vi.fn() },
  };
}

test('a registered package without a trusted publisher blocks the release', async () => {
  const core = actions();
  const fetch = vi.fn(async (url, { method }) => {
    if (method === 'HEAD' && !url.includes('/@xmob%2fqueries-api/')) return new Response();
    return new Response(null, { status: 404 });
  });
  await verifyNpm(core, { fetch });

  expect(core.getIDToken).toHaveBeenCalledExactlyOnceWith('npm:registry.npmjs.org');
  expect(fetch).toHaveBeenCalledWith(
    'https://registry.npmjs.org/-/npm/v1/oidc/token/exchange/package/@xmob%2fqueries-api',
    { method: 'POST', headers: { Authorization: 'Bearer github-id' }, redirect: 'error' },
  );
  expect(core.setFailed).toHaveBeenCalledExactlyOnceWith(
    expect.stringMatching(/@xmob\/queries-api.*404.*version-or-publish.yml/),
  );
  expect(core.setOutput).not.toHaveBeenCalled();
});

test.each([
  ['core', 404],
  ['queries-api', 403],
  ['queries-api', 500],
  ['queries-api', 200], // A successful HTTP response still needs a token.
])('an unexpected exchange for %s (HTTP %i) blocks the release', async (name, status) => {
  const core = actions();
  const fetch = async (url, { method }) => {
    if (method === 'POST') return Response.json({}, { status });
    return new Response(null, { status: url.includes(`/@xmob%2f${name}`) ? 404 : 200 });
  };
  await verifyNpm(core, { fetch });
  expect(core.setFailed).toHaveBeenCalledExactlyOnceWith(
    expect.stringContaining('@xmob/' + name),
  );
  expect(core.setOutput).not.toHaveBeenCalled();
});

test('only the unreserved queries-api name can be deferred during a release', async () => {
  const core = actions();
  const fetch = async (url, { method }) => {
    if (url.endsWith('/@xmob%2fqueries') && method === 'POST')
      return Response.json({ token: 'npm-credential' });
    if (url.includes('/@xmob%2fqueries')) return new Response(null, { status: 404 });
    return new Response();
  };
  await verifyNpm(core, { fetch });

  expect(core.info).toHaveBeenCalledExactlyOnceWith('@xmob/queries authenticated with npm');
  expect(core.warning).toHaveBeenCalledExactlyOnceWith(
    expect.stringContaining('@xmob/queries-api'),
  );
  expect(core.summary.write).toHaveBeenCalledOnce();
  expect(core.setOutput).toHaveBeenCalledExactlyOnceWith('deferQueriesApi', 'true');
  expect(core.setFailed).not.toHaveBeenCalled();
});

test('all unregistered packages fail manual verification', async () => {
  const core = actions();
  const fetch = async () => new Response(null, { status: 404 });
  await verifyNpm(core, { all: true, fetch });
  expect(core.setFailed).toHaveBeenCalledWith(expect.stringContaining('@xmob/queries-api'));
  expect(core.setOutput).not.toHaveBeenCalled();
});

test('queries-api joins the release as soon as npm grants it access', async () => {
  const core = actions();
  const fetch = async (url, { method }) => {
    if (method === 'POST') return Response.json({ token: 'npm-credential' });
    return new Response(null, { status: url.includes('queries-api') ? 404 : 200 });
  };
  await verifyNpm(core, { fetch });
  expect(core.info).toHaveBeenCalledExactlyOnceWith('@xmob/queries-api authenticated with npm');
  expect(core.setOutput).not.toHaveBeenCalled();
  expect(core.setFailed).not.toHaveBeenCalled();
});

test('manual verification checks all public packages and keeps credentials out of logs', async () => {
  const core = actions();
  const fetch = vi.fn(async () => Response.json({ token: 'npm-credential' }));
  await verifyNpm(core, { all: true, fetch });

  const urls = fetch.mock.calls.map(([url]) => url);
  expect(urls).toContainEqual(expect.stringMatching(/exchange\/package\/@xmob%2fcore$/));
  expect(urls).toContainEqual(expect.stringMatching(/exchange\/package\/@xmob%2fqueries-api$/));
  expect(urls.join()).not.toContain('chrome-extension');
  expect(core.info).toHaveBeenCalledTimes(urls.length);
  expect(core.info.mock.calls.join()).not.toContain('npm-credential');
  expect(core.setFailed).not.toHaveBeenCalled();
});

test('registry failures do not count as unpublished versions', async () => {
  const core = actions();
  const fetch = async () => new Response(null, { status: 503 });
  await expect(verifyNpm(core, { fetch })).rejects.toThrow(/HTTP 503/);
  expect(core.getIDToken).not.toHaveBeenCalled();
});
