import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin, PluginOption, ResolvedConfig } from 'vite';
import {
  coreEntry,
  solidEntry,
  solidCjsEntry,
  isSolidEntry,
  filter,
  selectSource,
} from './filter.js';

const aliases = {
  mobx: fileURLToPath(new URL('./mobx.js', import.meta.url)),
  'mobx-react-lite': '@xmob/react',
  'mobx-solid': '@xmob/solid',
} as const;

const resolvedCoreEntry = '\0' + coreEntry;
const resolvedSolidEntry = '\0' + solidEntry;
const resolvedSolidCjsEntry = '\0' + solidCjsEntry;
let transformer: Promise<typeof import('./transform.js')> | undefined;

export interface XmobOptions {
  framework?: 'react' | 'solid' | false;
  compat?: boolean | readonly (keyof typeof aliases)[];
}

function hasSolid(plugins: PluginOption[] = []): boolean {
  return plugins.some((plugin) =>
    Array.isArray(plugin)
      ? hasSolid(plugin)
      : !!plugin && 'name' in plugin && plugin.name === 'solid',
  );
}

export function xmob({ framework: requested, compat = false }: XmobOptions = {}): Plugin {
  let framework = requested || 'react';
  const enabled = (Object.keys(aliases) as (keyof typeof aliases)[])
    .filter((name) => compat === true || (compat && compat.includes(name)))
    .map((name) => ({ name, replacement: aliases[name] }));
  const alias = enabled.map(({ name, replacement }) => ({
    find: new RegExp(`^${name}$`),
    replacement,
  }));
  // Старые и новые импорты должны использовать одни и те же декораторы.
  if (enabled.some(({ name }) => name === 'mobx')) {
    alias.push({
      find: /^@xmob\/core$/,
      replacement: fileURLToPath(new URL('./compat-core.js', import.meta.url)),
    });
  }
  let root: string;
  let analysis: ReturnType<typeof import('./compat.js').analyze> | undefined;
  const consumers = () =>
    (analysis ??= import('./compat.js').then(({ analyze }) => analyze(root, enabled)));

  const plugin: Plugin = {
    name: 'xmob',
    enforce: 'pre',
    config(config, env) {
      if (requested === undefined) framework = hasSolid(config.plugins) ? 'solid' : 'react';
      const adapter = requested !== false && `@xmob/${framework}`;
      const dedupe = new Set(['@xmob/core']);
      if (adapter) {
        dedupe.add(adapter);
        dedupe.add(framework === 'solid' ? 'solid-js' : 'react');
      }
      for (const { name, replacement } of enabled) if (name !== 'mobx') dedupe.add(replacement);
      const defaults = {
        // The initial scan cannot see virtual modules or generated imports.
        // Late optimization can reload a hydrating page and repeat requests.
        optimizeDeps: {
          include: adapter ? [adapter, adapter + '/runtime', '@xmob/core/model'] : [],
        },
        resolve: {
          alias,
          dedupe: [...dedupe],
        },
      };
      if (!enabled.length) return defaults;
      const dir = resolve(config.root ?? '.');
      if (dir !== root) {
        root = dir;
        analysis = undefined;
      }
      if (env.command === 'build') {
        return import('vite').then(({ version, BuildEnvironment }) => {
          if (version !== '6.0.0') return defaults;
          // Only Vite 6.0.0 skips per-environment plugins for workers.
          // Instantiate its own CommonJS plugin separately for each bundle.
          let resolved: ResolvedConfig;
          plugin.configResolved = (config) => {
            resolved = config;
          };
          const plugins = () => {
            const cjs = resolved.plugins.find((p) => p.name === 'commonjs');
            const worker = new BuildEnvironment('client', resolved);
            return [cjs?.applyToEnvironment?.(worker) as PluginOption];
          };
          return { ...defaults, worker: { plugins } };
        });
      }
      if (env.mode === 'test' || process.env.VITEST) {
        return consumers().then(async ({ vitest }) => ({
          ...defaults,
          ...(await vitest(config)),
        }));
      }
      return defaults;
    },
  };
  if (enabled.length) {
    plugin.configEnvironment = async (name, options, env) => {
      if (name === 'client' || options.consumer === 'client') return;
      return (await consumers()).server(options, env.command === 'build');
    };
  }
  if (requested === false) return plugin;

  plugin.resolveId = {
    filter: { id: /^virtual:xmob\/(?:core|solid-tracking(?:\.cjs)?)$/ },
    handler(id) {
      if (id === coreEntry) return resolvedCoreEntry;
      if (framework === 'solid' && isSolidEntry(id)) {
        return { id: '\0' + id, moduleSideEffects: true };
      }
    },
  };
  plugin.load = {
    filter: { id: /^\x00virtual:xmob\/(?:core|solid-tracking(?:\.cjs)?)$/ },
    handler(id) {
      if (id === resolvedCoreEntry) {
        // A module-local binding allows React and Solid apps to coexist in one realm.
        return `
          export * from '@xmob/core';
          export { renderComponent as component } from '@xmob/${framework}/runtime';
          ${framework === 'react' ? "export { observer } from '@xmob/react';" : 'export const observer = view => view;'}
        `;
      }
      // Require the same ESM entry so mixed imports enable tracking only once.
      if (framework === 'solid' && id === resolvedSolidCjsEntry)
        return `require('${solidEntry}');`;
      if (framework === 'solid' && id === resolvedSolidEntry) {
        return 'import { enableObservableTracking } from "@xmob/solid";\nenableObservableTracking();';
      }
    },
  };
  plugin.transform = {
    order: 'pre',
    filter,
    handler(code, id) {
      const source = selectSource(code, id, framework);
      if (!source) return;
      const rolldownClient =
        source.tracking &&
        this?.environment?.mode === 'build' &&
        this.environment.config.consumer === 'client' &&
        'rolldownVersion' in this.meta;
      return (transformer ??= import('./transform.js')).then(({ transform }) =>
        transform(code, source, rolldownClient),
      );
    },
  };
  return plugin;
}

export default xmob;
