import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [react, vite] = process.argv.slice(2);
if (!['18', '19'].includes(react) || !['6', '7', '8'].includes(vite)) {
  throw new Error('Usage: pnpm test:compatibility <React 18|19> <Vite 6|7|8>');
}

// Keep the consumer outside the workspace so missing peer dependencies cannot
// resolve to the versions installed for xmob's own tests.
const app = mkdtempSync(join(tmpdir(), 'xmob-consumer-'));
const run = (command, args) => execFileSync(command, args, { cwd: app, stdio: 'inherit' });

try {
  execFileSync(
    'pnpm',
    [
      '-r',
      '--filter',
      '@xmob/*',
      '--filter',
      '!@xmob/chrome-extension',
      '--filter',
      '!@xmob/cli',
      'pack',
      '--pack-destination',
      app,
    ],
    { stdio: 'inherit' },
  );
  cpSync('tsconfig.base.json', join(app, 'tsconfig.base.json'));
  cpSync('examples', join(app, 'examples'), {
    recursive: true,
    filter: (file) => !/(^|[/\\])(node_modules|dist|modules)$/.test(file),
  });
  writeFileSync(join(app, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  const archives = readdirSync(app).filter((name) => name.endsWith('.tgz'));
  const core = archives.find((name) => name.startsWith('xmob-core-'));
  if (!core) throw new Error('Missing @xmob/core archive');
  // Both scaffolds must work before installing adapters or any optional generator peers.
  run('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts', core]);
  run('node_modules/.bin/xmob', ['generate', '--help']);
  run('node_modules/.bin/xmob', ['generate', 'component', 'UserCard']);
  run('node_modules/.bin/xmob', ['generate', 'model', 'Session']);
  run('npm', [
    'install',
    '--no-audit',
    '--no-fund',
    '--ignore-scripts',
    ...archives.filter((name) => name !== core),
    'jsdom@27',
    'typescript@5.9',
    '@types/node@24',
    'react@' + react,
    'react-dom@' + react,
    '@types/react@' + react,
    '@types/react-dom@' + react,
    'solid-js@1',
    'vite@' + vite,
    '@vitejs/plugin-react@5',
    'vite-plugin-solid@2',
  ]);

  // Resolve the installed package through Node, including its public exports map.
  cpSync('scripts/check-model-completions.mjs', join(app, 'check-model-completions.mjs'));
  run('node', ['check-model-completions.mjs']);
  run('node_modules/.bin/xmob', ['generate', 'api', '--help']);
  run('node', [
    '--input-type=module',
    '--eval',
    `
      import assert from 'node:assert/strict';
      import { readFileSync } from 'node:fs';
      import * as core from '@xmob/core';
      import * as di from '@xmob/core/di';
      import { signal } from '@xmob/core/internal';
      import * as mobx from '@xmob/core/mobx';
      import { infiniteQuery, query } from '@xmob/queries';
      import { Endpoint, HttpClient } from '@xmob/queries-api';
      import { generateApi } from '@xmob/queries-api/cli';
      import * as routing from '@xmob/routing';
      import { obs } from '@xmob/solid';
      import { renderComponent } from '@xmob/solid/runtime';
      import { createComponent } from 'solid-js';
      import { renderToString } from 'solid-js/web';
      const manifest = JSON.parse(readFileSync('node_modules/@xmob/core/package.json', 'utf8'));
      assert.deepEqual(Object.keys(manifest.exports).sort(), [
        '.', './cli', './cli/api', './di', './internal', './mobx', './model', './modules',
      ]);
      const common = Object.keys(core).filter((key) => !(key in di));
      assert.deepEqual(Object.keys(mobx), [
        ...common, '$mobx', '_getGlobalState', '_isComputingDerivation',
      ].sort());
      for (const key of common) assert.equal(mobx[key], core[key], key);
      const shared = mobx.observable.box(0);
      const values = [];
      const stop = mobx.autorun(() => values.push(shared.get()));
      shared.set(1);
      stop();
      shared.set(2);
      assert.deepEqual(values, [0, 1]);
      const count = signal(1);
      assert.equal(core.isBoxedObservable(count), true);
      const cached = core.computed(() => ({ count: count.get() }));
      core.runInAction(() => {
        const first = cached.get();
        assert.equal(cached.get(), first);
        count.set(2);
        assert.equal(cached.get().count, 2);
      });
      // Exercise Solid's server export conditions in the installed app.
      const source = core.createAtom('clock', () => assert.fail('SSR subscribed'));
      let reads = 0;
      const images = core.computed(() => {
        source.reportObserved();
        reads++;
        return {};
      }, { keepAlive: true });
      const same = () => images.get() === images.get();
      const Photo = renderComponent(class Avatar {}, () => String(same()));
      for (let n = 1; n <= 2; n++) {
        assert.equal(renderToString(() => createComponent(Photo, {})), 'true');
        assert.equal(reads, n);
      }
      assert.equal(obs(same)(), true);
      assert.equal(reads, 3);

      assert.equal(typeof query, 'function');
      assert.equal(typeof infiniteQuery, 'function');
      const ping = new Endpoint({ operationId: 'ping', method: 'GET', path: '/ping' }, {
        httpClient: new HttpClient({ fetch: async () => Response.json('pong') }),
      });
      assert.equal((await ping()).data, 'pong');
      const api = JSON.parse(readFileSync('node_modules/@xmob/queries-api/package.json', 'utf8'));
      assert.equal(api.dependencies, undefined);
      for (const peer of ['swagger-typescript-api', 'zod', 'msw', 'vitest'])
        assert.equal(api.peerDependenciesMeta[peer].optional, true);
      await assert.rejects(generateApi({ input: {}, output: '.' }), /add -D swagger-typescript-api/);
      const pkg = JSON.parse(readFileSync('node_modules/@xmob/routing/package.json', 'utf8'));
      assert.equal(pkg.peerDependenciesMeta.zod.optional, true);
      assert.equal(pkg.dependencies.zod, undefined);
      assert.equal('codecs' in routing, false);
      const router = routing.createRouter();
      const list = router.route('/list');
      await router.start();
      await list.open({ query: { page: 2 } });
      await router.query.param('tag').set(['one', 'two']);
      assert.deepEqual(list.query.tag, ['one', 'two']);
      assert.equal(list.query.page, '2');
      router.destroy();
      assert.throws(() => import.meta.resolve('@xmob/core/signals'), {
        code: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
      });
      for (const name of ['refBox', 'signal', 'batch', 'effect']) assert.equal(name in core, false);
    `,
  ]);

  // The workspace uses React 19. Check legacy function defaults with the installed React 18 types.
  const reactChecks = react === '18' ? ['react18-observer.tsx'] : [];
  for (const file of reactChecks) cpSync(join('scripts', file), join(app, file));

  for (const framework of ['react', 'solid']) {
    console.log('Checking ' + framework + ' with Vite ' + vite);
    run('node', [
      'node_modules/typescript/bin/tsc',
      '--noEmit',
      '--strict',
      '--isolatedModules',
      '--verbatimModuleSyntax',
      '--module',
      'ESNext',
      '--moduleResolution',
      'Bundler',
      '--target',
      'ES2022',
      '--jsx',
      ...(framework === 'react'
        ? ['react-jsx', ...reactChecks]
        : ['preserve', '--jsxImportSource', 'solid-js']),
      // Core's CLI adapter and the runtime declarations must not import optional peer types.
      'node_modules/@xmob/core/dist/cli/generate/api/index.d.ts',
      'node_modules/@xmob/routing/dist/index.d.ts',
      'node_modules/@xmob/queries-api/dist/index.d.ts',
      'user-card/index.tsx',
      'session/model.ts',
      'examples/models/app.tsx',
      'examples/models/product-page.ts',
      'examples/models/viewport.tsx',
      'examples/' + framework + '/main.tsx',
      'examples/' + framework + '/vite.config.ts',
    ]);
    run('node', ['node_modules/vite/bin/vite.js', 'build', 'examples/' + framework]);
  }
  cpSync('scripts/check-react-hydration.mjs', join(app, 'check-react-hydration.mjs'));
  run('node', ['check-react-hydration.mjs']);

  // Keep the optional-tooling checks above isolated from the migration fixture.
  run('npm', [
    'install',
    '--no-audit',
    '--no-fund',
    '--ignore-scripts',
    // Vitest 4.0 reads SSR inlining rules before Vite runs configEnvironment.
    vite === '7' ? 'vitest@4.0.18' : 'vitest@4',
    'mobx@6',
    'mobx-solid@0.4',
    'mobx-react-lite@4',
  ]);
  cpSync('scripts/mobx/selection.tsx', join(app, 'compat-react/selection.test.tsx'));
  cpSync('scripts/check-vite-compat.mjs', join(app, 'check-vite-compat.mjs'));
  run('node', ['check-vite-compat.mjs']);
} finally {
  rmSync(app, { recursive: true, force: true });
}
