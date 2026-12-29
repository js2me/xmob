// pnpm bench:vite [path/to/old/dist/index.js]
import { strict as assert } from 'node:assert';
import { AsyncLocalStorage } from 'node:async_hooks';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const median = (samples) => samples.sort((a, b) => a - b)[Math.floor(samples.length / 2)];
const graphEntry = '/src/bench-entry.js';

// Include injected, plain and already observed views, plus stores and TSX
// data modules that don't need to be parsed by xmob.
function mixedGraph() {
  const files = new Map();
  const data = Array.from({ length: 40 }, (_, i) => '["col' + i + '", ' + i + ']').join(',\n');
  let exports = '';
  for (let i = 0; i < 600; i++) {
    const id = '/src/m' + i + (i % 3 === 1 ? '.ts' : '.tsx');
    const name = i % 3 === 0 ? 'View' + i : 'item';
    exports += `export { ${name} as item${i} } from "${id}";\n`;
    if (i % 15 === 0) {
      files.set(
        id,
        `import {inject} from '@xmob/core';
        class Theme { value = 'dark' }
        export function View${i}(props: {label: string}) {
          const theme = inject.get(Theme);
          return <div>{theme.value}{props.label}</div>
        }`,
      );
    } else if (i % 3 === 1) {
      files.set(
        id,
        `import {observable} from '@xmob/core';
        export class item { constructor(readonly label: string) {} value = observable.box(${i}) }`,
      );
    } else if (i % 3 === 0) {
      files.set(
        id,
        `export const View${i} = ({rows}: {rows: string[]}) => (
          <ul>{rows.map((row, index) => <li key={index}>{row}</li>)}</ul>
        );`,
      );
    } else if (i % 2 === 0) {
      files.set(
        id,
        `import {observer} from '@xmob/core';
        export const item = observer(({label}: {label: string}) => <p>{label}</p>)`,
      );
    } else files.set(id, 'export const item = [' + data + '] as const;');
  }
  files.set(graphEntry, exports);
  return {
    name: 'bench-graph',
    resolveId(id) {
      if (files.has(id)) return id;
    },
    load(id) {
      return files.get(id);
    },
  };
}

// Count only xmob's Babel calls. The framework plugins can use the same Babel instance.
// Run this probe in a separate process so it cannot warm the timed imports.
function countWork(entry) {
  const require = createRequire(entry);
  const active = new AsyncLocalStorage();
  let counts = {};
  function count(name, fn) {
    return Object.assign(function (...args) {
      if (active.getStore()) counts[name]++;
      return fn.apply(this, args);
    }, fn);
  }
  const parser = require('@babel/parser');
  parser.parse = count('parse', parser.parse);
  const traverse = require('@babel/traverse');
  traverse.default = count('walk', traverse.default);
  // traverseFast is a read-only re-export in Babel 7.
  const fast = require('@babel/types/lib/traverse/traverseFast.js');
  fast.default = count('fast', fast.default);
  return {
    reset() {
      counts = { resolveId: 0, load: 0, transform: 0, parse: 0, walk: 0, fast: 0 };
      return counts;
    },
    watch(plugin) {
      for (const name of ['resolveId', 'load', 'transform']) {
        const hook = plugin[name];
        const handler = typeof hook === 'function' ? hook : hook.handler;
        plugin[name] = {
          ...hook,
          handler(...args) {
            counts[name]++;
            return active.run(true, () => handler.apply(this, args));
          },
        };
      }
      return plugin;
    },
  };
}

async function run(entry, framework, mode) {
  const probe = mode === 'counts' && countWork(entry);
  const times = {};
  const counts = {};
  const start = performance.now();
  const { default: xmob } = await import(entry);
  if (mode === 'dev') times.import = performance.now() - start;
  const { createServer, build, normalizePath, version } = await import('vite');
  const { default: adapter } = await import(
    framework === 'react' ? '@vitejs/plugin-react' : 'vite-plugin-solid'
  );
  const plugins = () => [probe ? probe.watch(xmob()) : xmob(), adapter()];
  const config = { configFile: false, logLevel: 'silent' };
  if (mode !== 'build') {
    if (probe) counts.first = probe.reset();
    const view = normalizePath(resolve('examples/file-list.tsx'));
    const source = readFileSync(view, 'utf8');
    let revision = 0;
    const server = await createServer({
      ...config,
      server: { middlewareMode: true, watch: null, hmr: false, preTransformRequests: false },
      plugins: [
        ...plugins(),
        {
          name: 'bench-edits',
          enforce: 'pre',
          config(config) {
            // Measure the same module graph without depending on an optimizer cache.
            config.optimizeDeps = { noDiscovery: true, include: [] };
          },
          load(id) {
            if (id === view) return source.replace('xmob /', 'xmob ' + revision + ' /');
          },
        },
      ],
    });
    try {
      const env = server.environments.client;
      const ready = performance.now();
      times.startup = ready - start;
      for (const id of [
        '/examples/' + framework + '/main.tsx',
        '/examples/file-list.tsx',
        '/examples/review.ts',
        '/examples/files.ts',
        '/examples/style.css',
        '\0virtual:xmob/core',
        ...(framework === 'solid' ? ['\0virtual:xmob/solid-tracking'] : []),
      ])
        assert.ok(await env.transformRequest(id));
      times.first = performance.now() - ready;
      times.ready = performance.now() - start;
      const mod = env.moduleGraph.getModuleById(view);
      const samples = [];
      // The server side of an HMR update, with different source on every request.
      for (revision = 1; revision <= (probe ? 1 : 21); revision++) {
        if (probe) counts.hmr = probe.reset();
        const before = performance.now();
        env.moduleGraph.invalidateModule(mod, new Set(), Date.now(), true);
        const result = await env.transformRequest('/examples/file-list.tsx');
        samples.push(performance.now() - before);
        assert.ok(result.code.includes('xmob ' + revision + ' /'));
      }
      times.hmr = median(samples);
    } finally {
      await server.close();
    }
  }
  if (mode !== 'dev') {
    if (probe) counts.build = probe.reset();
    await build({
      ...config,
      root: 'examples/' + framework,
      plugins: plugins(),
      build: { write: false },
    });
    times.build = performance.now() - start;
    if (probe) counts.mixed = probe.reset();
    const fixture = mixedGraph();
    const before = performance.now();
    const output = await build({
      ...config,
      plugins: [...plugins(), fixture],
      build: {
        write: false,
        lib: { entry: graphEntry, formats: ['es'], fileName: 'bundle' },
        rollupOptions: { external: [/^@xmob\//, /^react(?:\/|$)/, /^solid-js(?:\/|$)/] },
      },
    });
    times.mixed = performance.now() - before;
    const [chunk] = (Array.isArray(output) ? output[0] : output).output;
    const hash = createHash('sha256').update(chunk.code).digest('hex');
    return { version, times, counts, hash };
  }
  return { version, times, counts };
}

if (process.argv[2] === '--run') {
  console.log(JSON.stringify(await run(...process.argv.slice(3))));
} else {
  const entries = { current: import.meta.resolve('@xmob/vite-plugin') };
  if (process.argv[2]) entries.baseline = pathToFileURL(process.argv[2]).href;
  const rows = [];
  const counts = [];
  for (const framework of ['react', 'solid']) {
    const sample = (entry, mode) =>
      JSON.parse(
        execFileSync(process.execPath, [process.argv[1], '--run', entry, framework, mode], {
          encoding: 'utf8',
        }),
      );
    const times = {};
    let hash;
    for (const [label, entry] of Object.entries(entries)) {
      const result = sample(entry, 'counts');
      hash ??= result.hash;
      assert.equal(result.hash, hash, 'Mixed bundle differs between plugin versions');
      for (const [phase, stats] of Object.entries(result.counts)) {
        counts.push({ framework, label, phase, ...stats });
      }
      times[label] = { vite: result.version, framework, label };
    }
    for (let i = 0; i < 5; i++) {
      for (const [label, entry] of Object.entries(entries)) {
        for (const mode of ['dev', 'build']) {
          for (const [key, ms] of Object.entries(sample(entry, mode).times)) {
            (times[label][key] ??= []).push(ms);
          }
        }
      }
    }
    for (const row of Object.values(times)) {
      for (const [key, value] of Object.entries(row)) {
        if (Array.isArray(value)) row[key] = Number(median(value).toFixed(2));
      }
      rows.push(row);
    }
  }
  console.log(
    'Median ms over 5 runs. Startup includes imports. Ready includes first transforms. HMR excludes browser time. Build is cold, mixed is a warm 600-module build.',
  );
  console.table(rows);
  console.log('xmob hook and Babel calls per phase. Walk includes Babel scope analysis.');
  console.table(counts);
}
