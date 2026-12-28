import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { build, createServer, version } from 'vite';

// Run in the packed consumer with real MobX packages still installed for types.
// Neither the client, the worker, SSR nor Vitest gets any special alias settings.
for (const framework of ['react', 'solid']) {
  console.log('Checking MobX compatibility with ' + framework + ' on Vite ' + version);
  const react = framework === 'react';
  const binding = react ? 'observer' : 'obs';
  const adapter = react ? 'mobx-react-lite' : 'mobx-solid';
  const root = resolve('compat-' + framework);
  const write = (file, content) => {
    const path = resolve(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, typeof content === 'string' ? content : JSON.stringify(content));
  };
  write('package.json', {
    private: true,
    type: 'module',
    dependencies: { '@demo/ui': '*', mobx: '*', [adapter]: '*' },
  });
  write(
    'vite.config.js',
    `
    import xmob from '@xmob/vite-plugin';
    import framework from '${react ? '@vitejs/plugin-react' : 'vite-plugin-solid'}';
    export default { plugins: [xmob({ compat: ['mobx', '${adapter}'] }), framework()] };
  `,
  );
  const ui = 'node_modules/@demo/ui/';
  write(ui + 'package.json', {
    name: '@demo/ui',
    type: 'module',
    exports: './index.js',
    optionalDependencies: { stores: '*' },
  });
  write(ui + 'index.js', "export * from 'stores';");
  const stores = ui + 'node_modules/stores/';
  write(stores + 'package.json', {
    name: 'stores',
    type: 'module',
    exports: './index.js',
    dependencies: { reader: '*' },
    peerDependencies: { [adapter]: '*' },
  });
  write(
    stores + 'index.js',
    `
    import legacy from '${react ? 'reader' : 'reader/tools/index'}';
    export const { count, observe, fromRequire } = legacy;
    export { ${binding} as render } from '${adapter}';
  `,
  );
  write(stores + 'node_modules/reader/package.json', {
    name: 'reader',
    exports: react ? './index.cjs' : { './tools/*': './*.cjs' },
    peerDependencies: { mobx: '*', [adapter]: '*' },
  });
  write(
    stores + 'node_modules/reader/index.cjs',
    `
    const { observable, autorun } = require('mobx');
    module.exports = {
      count: observable.box(0),
      observe: autorun,
      fromRequire: require('${adapter}').${binding},
    };
  `,
  );
  write(
    'imports.ts',
    `
    export { observable as old } from 'mobx';
    export { ${binding} as previous } from '${adapter}';
  `,
  );
  write(
    'check.js',
    `
    import { observable, autorun } from '@xmob/core';
    import { ${binding} } from '@xmob/${framework}';
    import { old, previous } from './imports';
    import { count, observe, render, fromRequire } from '@demo/ui';
    if (old !== observable || observe !== autorun) throw Error('Duplicate store runtime');
    if (previous !== ${binding} || render !== ${binding} || fromRequire !== ${binding})
      throw Error('Duplicate ${framework} binding');
    const seen = [];
    const stop = autorun(() => seen.push(count.get()));
    count.set(1);
    stop();
    export const checks = seen.join();
  `,
  );
  const expected = '0,1';
  write('index.html', '<script type="module" src="/check.js"></script>');
  const server = await createServer({
    root,
    logLevel: 'warn',
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  });
  try {
    assert.equal((await server.ssrLoadModule('/check.js')).checks, expected);
    const client = await server.transformRequest('/check.js');
    assert.ok(client);
    await server.waitForRequestsIdle();
    // Load the optimized imports before closing a cold dev server.
    const app = await server.environments.client.moduleGraph.getModuleByUrl('/check.js');
    assert.ok(app);
    for (const dependency of app.importedModules) {
      assert.ok(await server.transformRequest(dependency.url));
    }
  } finally {
    await server.close();
  }

  write(
    'checks.test.js',
    `
    import { test, expect } from 'vitest';
    import { checks } from './check.js';
    test('shares the runtime', () => expect(checks).toBe('${expected}'));
    ${
      react
        ? ''
        : `
      import { createRoot } from 'solid-js';
      import { observable } from 'mobx';
      import { obs } from 'mobx-solid';
      test('uses the Solid browser runtime in DOM tests', () => createRoot(dispose => {
        const count = observable.box(0);
        const read = obs(() => count.get());
        count.set(1);
        expect(read()).toBe(1);
        dispose();
      }));
    `
    }
  `,
  );
  execFileSync(process.execPath, [resolve('node_modules/vitest/vitest.mjs'), 'run'], {
    cwd: root,
    stdio: 'inherit',
  });

  write('worker.js', "import { checks } from './check.js'; self.postMessage(checks);");
  write(
    'client.js',
    `
    import { checks } from './check.js';
    import url from './worker.js?worker&url';
    globalThis.result = { checks, url };
  `,
  );
  for (const ssr of [true, false]) {
    const result = await build({
      root,
      logLevel: 'warn',
      build: {
        ssr,
        outDir: ssr ? 'dist/server' : 'dist/client',
        rollupOptions: { input: resolve(root, ssr ? 'check.js' : 'client.js') },
      },
    });
    const { output } = Array.isArray(result) ? result[0] : result;
    const entry = output.find((item) => item.isEntry);
    assert.ok(entry);
    for (const chunk of output) {
      if (chunk.type !== 'chunk') continue;
      for (const id of Object.keys(chunk.modules)) {
        assert.doesNotMatch(id, /\/node_modules\/(mobx|mobx-react-lite|mobx-solid)\//);
      }
      for (const id of [...chunk.imports, ...chunk.dynamicImports]) {
        assert.doesNotMatch(id, /^(mobx|mobx-react-lite|mobx-solid)$/);
      }
    }
    if (ssr) {
      const built = await import(pathToFileURL(resolve(root, 'dist/server', entry.fileName)));
      assert.equal(built.checks, expected);
    } else {
      const context = { clearTimeout, setTimeout };
      runInNewContext(entry.code, context);
      assert.equal(context.result.checks, expected);
      const worker = output.find((item) => '/' + item.fileName === context.result.url);
      assert.ok(worker);
      let checks;
      runInNewContext(String(worker.source), {
        clearTimeout,
        setTimeout,
        self: {
          postMessage(data) {
            checks = data;
          },
        },
      });
      assert.equal(checks, expected);
    }
  }
}

// The old packages still supply the types without any tsconfig mappings.
execFileSync(
  process.execPath,
  [
    'node_modules/typescript/bin/tsc',
    '--noEmit',
    '--strict',
    '--skipLibCheck',
    '--module',
    'ESNext',
    '--moduleResolution',
    'Bundler',
    'compat-react/imports.ts',
    'compat-solid/imports.ts',
  ],
  { stdio: 'inherit' },
);
