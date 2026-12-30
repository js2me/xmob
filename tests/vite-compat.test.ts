import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createServer, resolveConfig } from 'vite';
import { expect, onTestFinished, test } from 'vitest';
import type {} from 'vitest/config';
import xmob, { type XmobOptions } from '@xmob/vite-plugin';

async function project() {
  await mkdir('dist', { recursive: true });
  const root = await mkdtemp(resolve('dist/compat-'));
  onTestFinished(() => rm(root, { recursive: true, force: true }));

  async function pkg(path: string, manifest: object, code: string) {
    const directory = join(root, path);
    await mkdir(directory, { recursive: true });
    await writeFile(
      join(directory, 'package.json'),
      JSON.stringify({ type: 'module', exports: './index.js', ...manifest }),
    );
    await writeFile(join(directory, 'index.js'), code);
  }

  await pkg(
    '',
    {
      workspaces: [],
      devDependencies: { '@demo/app': '*', untouched: '*', 'other-adapter': '*' },
    },
    `export { read, watch } from '@demo/app';`,
  );
  await pkg(
    'node_modules/@demo/app',
    { optionalDependencies: { nested: '*', missing: '*' } },
    `export { read, watch } from 'nested';`,
  );
  await pkg(
    'node_modules/@demo/app/node_modules/nested',
    { dependencies: { '@demo/app': '*' }, peerDependencies: { mobx: '*' } },
    `export { autorun as watch } from 'mobx';
     export const read = (await import('mobx')).observable;`,
  );
  await pkg('node_modules/mobx', {}, 'export const observable = 1, autorun = 2;');
  await pkg('node_modules/untouched', {}, 'export default 1;');
  await pkg(
    'node_modules/other-adapter',
    { peerDependencies: { 'mobx-solid': '*' } },
    `export { obs } from 'mobx-solid';`,
  );
  return root;
}

test('SSR follows the whole dependency chain only for enabled aliases', async () => {
  const root = await project();
  async function load(compat: XmobOptions['compat']) {
    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [xmob({ framework: false, compat })],
      server: { middlewareMode: true, ws: false, hmr: false, watch: null },
      ssr: { noExternal: ['existing'], external: ['untouched'] },
    });
    try {
      expect(server.config.ssr.external).toContain('untouched');
      const filter = server.config.ssr.noExternal;
      if (!Array.isArray(filter)) throw Error('Expected selective SSR inlining');
      const included = (id: string) =>
        filter.some((item) => (typeof item === 'string' ? item === id : item.test(id)));
      expect(included('existing')).toBe(true);
      expect(included('untouched')).toBe(false);
      expect(included('other-adapter')).toBe(compat === true);
      expect(included('/app/node_modules/@demo/app/node_modules/untouched/index.js')).toBe(
        false,
      );
      expect(included('/app/node_modules/@demo/app-extra/index.js')).toBe(false);
      return await server.ssrLoadModule('/index.js');
    } finally {
      await server.close();
    }
  }
  for (const value of [undefined, false, []] as const) {
    expect((await load(value)).read).toBe(1);
  }
  for (const value of [['mobx'], true] as const) {
    const { read, watch } = await load(value);
    const count = read.box(0);
    const seen: number[] = [];
    const stop = watch(() => seen.push(count.get()));
    count.set(1);
    stop();
    expect(seen).toEqual([0, 1]);
  }
});

test('Vitest 4.0 gets ESM consumers before configEnvironment without enabling the optimizer', async () => {
  const root = await project();
  await mkdir(join(root, 'node_modules/vitest'));
  await writeFile(
    join(root, 'node_modules/vitest/package.json'),
    JSON.stringify({ name: 'vitest', version: '4.0.18' }),
  );
  for (const inline of [true as const, ['existing']]) {
    const config = await resolveConfig(
      {
        root,
        mode: 'test',
        configFile: false,
        plugins: [xmob({ framework: false, compat: true })],
        ssr: { external: ['other-adapter'] },
        environments: { ssr: { resolve: { external: ['@xmob/solid'] } } },
        test: { server: { deps: { inline, external: ['@xmob/react'] } } },
      },
      'serve',
    );
    expect(config.test?.deps?.optimizer).toBeUndefined();
    const rules = config.test?.server?.deps?.inline;
    if (inline === true) {
      expect(rules).toBe(true);
      continue;
    }
    expect(rules).toEqual(['existing', expect.any(RegExp)]);
    if (!Array.isArray(rules)) throw Error('Expected selective inlining');
    const consumer = rules[1] as RegExp;
    expect(consumer.test('/app/node_modules/@demo/app/index.js')).toBe(true);
    expect(consumer.test('/app/node_modules/@demo/app/node_modules/nested/index.js')).toBe(
      true,
    );
    expect(consumer.test('/app/node_modules/@demo/app/node_modules/untouched/index.js')).toBe(
      false,
    );
    expect(consumer.test('/app/node_modules/@xmob/solid/index.js')).toBe(false);
    expect(consumer.test('/app/node_modules/@xmob/react/index.js')).toBe(false);
    expect(consumer.test('/app/node_modules/other-adapter/index.js')).toBe(false);
  }
});

test('SSR shares the store runtime with legacy and conditional CommonJS entries', async () => {
  const root = await project();
  const legacy = join(root, 'node_modules/untouched');
  const conditional = join(root, 'node_modules/other-adapter');
  const requireStore = 'module.exports = require("mobx").observable;';
  await writeFile(
    join(legacy, 'package.json'),
    JSON.stringify({ main: 'index', peerDependencies: { mobx: '*' } }),
  );
  await writeFile(join(legacy, 'index.js'), requireStore);
  await writeFile(join(legacy, 'reader.js'), requireStore);
  await writeFile(join(legacy, 'build.js'), 'throw Error("unrelated script");');
  await writeFile(
    join(conditional, 'package.json'),
    JSON.stringify({
      type: 'module',
      exports: { browser: './index.js', node: './server.cjs' },
      dependencies: { mobx: '*' },
    }),
  );
  await writeFile(join(conditional, 'server.cjs'), requireStore);
  await writeFile(
    join(root, 'index.js'),
    `import { observable } from '@xmob/core';
     import legacy from 'untouched';
     import reader from 'untouched/reader.js';
     import conditional from 'other-adapter';
     export const shared = [legacy, reader, conditional].every(value => value === observable);`,
  );
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [xmob({ framework: false, compat: ['mobx'] })],
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  });
  try {
    expect(server.config.ssr.optimizeDeps.include).not.toContain('untouched/build.js');
    expect((await server.ssrLoadModule('/index.js')).shared).toBe(true);
  } finally {
    await server.close();
  }
});

test('keeps user SSR and optimizer choices with compatibility enabled', async () => {
  const root = await project();
  const lib = join(root, 'node_modules/untouched');
  await mkdir(join(lib, 'private'));
  await writeFile(join(lib, 'private/internal.cjs'), 'module.exports = {};');
  await writeFile(join(lib, 'public.cjs'), 'module.exports = require("mobx");');
  await writeFile(
    join(lib, 'package.json'),
    JSON.stringify({
      peerDependencies: { mobx: '*' },
      exports: {
        './*': './*.cjs',
        './private/*': null,
        './dom': { browser: './dom.cjs' },
        './legacy': './index.cjs',
        './esm': { import: './index.mjs', require: './index.cjs' },
      },
    }),
  );
  const plugin = xmob({ framework: false, compat: ['mobx'] });
  const config = await resolveConfig(
    {
      root,
      configFile: false,
      plugins: [plugin],
      ssr: { noExternal: true, optimizeDeps: { include: ['mine'], exclude: ['legacy'] } },
      environments: {
        custom: { consumer: 'server', resolve: { external: ['untouched'] } },
        browser: { consumer: 'client' },
      },
      test: {
        deps: { optimizer: { ssr: { enabled: false }, client: { include: ['my-client'] } } },
      },
    },
    'serve',
  );
  expect(config.ssr.noExternal).toBe(true);
  expect(config.environments.ssr.optimizeDeps.include).toEqual([
    'mine',
    'untouched/legacy',
    'untouched/public',
  ]);
  expect(config.environments.ssr.optimizeDeps.exclude).toContain('legacy');
  expect(config.environments.custom.optimizeDeps.include).not.toContain('untouched/legacy');
  expect(config.environments.browser.resolve.noExternal).toEqual([]);
  expect(config.test?.deps?.optimizer?.ssr).toEqual({ enabled: false });
  expect(config.test?.deps?.optimizer?.client?.include).toEqual([
    'my-client',
    'untouched/dom',
    'untouched/legacy',
    'untouched/public',
  ]);
});

test('does not inspect dependencies with no aliases selected', async () => {
  const root = await project();
  await writeFile(join(root, 'node_modules/untouched/package.json'), 'not JSON');
  for (const compat of [undefined, false, []] as const) {
    const plugin = xmob({ compat });
    expect(plugin.configEnvironment).toBeUndefined();
    const config = await resolveConfig({ root, configFile: false, plugins: [plugin] }, 'serve');
    expect(config.ssr.noExternal).toEqual([]);
    expect(config.test?.deps?.optimizer).toBeUndefined();
  }
});
