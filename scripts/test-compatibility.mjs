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
  execFileSync('pnpm', ['-r', 'pack', '--pack-destination', app], { stdio: 'inherit' });
  cpSync('tsconfig.base.json', join(app, 'tsconfig.base.json'));
  cpSync('examples', join(app, 'examples'), {
    recursive: true,
    filter: (file) => !/(^|[/\\])(node_modules|dist|modules)$/.test(file),
  });
  writeFileSync(join(app, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  run('npm', [
    'install',
    '--no-audit',
    '--no-fund',
    '--ignore-scripts',
    ...readdirSync(app).filter((name) => name.endsWith('.tgz')),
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
  run('node', [
    '--input-type=module',
    '--eval',
    `
      import assert from 'node:assert/strict';
      import * as core from '@xmob/core';
      import { observable } from '@xmob/core/mobx';
      import { query } from '@xmob/queries';
      import { createRouter } from '@xmob/routing';
      assert.equal(observable, core.observable);
      assert.equal(typeof query, 'function');
      assert.equal(typeof createRouter, 'function');
      assert.throws(() => import.meta.resolve('@xmob/core/signals'), {
        code: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
      });
      for (const name of ['signal', 'batch', 'effect']) assert.equal(name in core, false);
    `,
  ]);

  for (const framework of ['react', 'solid']) {
    console.log('Checking ' + framework + ' with Vite ' + vite);
    run('node', [
      'node_modules/typescript/bin/tsc',
      '--noEmit',
      '--strict',
      '--module',
      'ESNext',
      '--moduleResolution',
      'Bundler',
      '--target',
      'ES2022',
      '--jsx',
      ...(framework === 'react'
        ? ['react-jsx']
        : ['preserve', '--jsxImportSource', 'solid-js']),
      'examples/' + framework + '/main.tsx',
      'examples/' + framework + '/vite.config.ts',
    ]);
    run('node', ['node_modules/vite/bin/vite.js', 'build', 'examples/' + framework]);
  }
  cpSync('scripts/check-react-hydration.mjs', join(app, 'check-react-hydration.mjs'));
  run('node', ['check-react-hydration.mjs']);
} finally {
  rmSync(app, { recursive: true, force: true });
}
