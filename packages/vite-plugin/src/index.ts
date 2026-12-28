import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin, PluginOption, ResolvedConfig } from 'vite';
import { coreEntry, solidEntry, solidSetup, filter, selectSource } from './filter.js';

const aliases = {
  mobx: fileURLToPath(new URL('./mobx.js', import.meta.url)),
  'mobx-react-lite': '@xmob/react',
  'mobx-solid': '@xmob/solid',
} as const;

const resolvedCoreEntry = '\0' + coreEntry;
const resolvedSolidEntry = '\0' + solidEntry;
const setupSuffix = '?xmob-solid-setup';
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
          alias: enabled.map(({ name, replacement }) => ({
            find: new RegExp(`^${name}$`),
            replacement,
          })),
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
    filter: { id: /^virtual:xmob\/(?:core|solid-tracking|solid-setup)$/ },
    handler(id, importer) {
      if (id === coreEntry) return resolvedCoreEntry;
      if (framework === 'solid' && id === solidSetup && importer) {
        if (!this.getModuleInfo(importer)?.meta.xmobSolidSetup) return;
        // Preserve the original directory for relative setup imports.
        return { id: importer + setupSuffix, moduleSideEffects: true };
      }
      if (framework === 'solid' && id === solidEntry) {
        return { id: resolvedSolidEntry, moduleSideEffects: true };
      }
    },
  };
  plugin.load = {
    filter: { id: [/^\x00virtual:xmob\/(?:core|solid-tracking)$/, /\?xmob-solid-setup$/] },
    handler(id) {
      if (framework === 'solid' && id.endsWith(setupSuffix)) {
        return this.getModuleInfo(id.slice(0, -setupSuffix.length))?.meta.xmobSolidSetup;
      }
      if (id === resolvedCoreEntry) {
        // A module-local binding allows React and Solid apps to coexist in one realm.
        return `
          export * from '@xmob/core';
          export { renderComponent as component } from '@xmob/${framework}/runtime';
          ${framework === 'react' ? "export { observer } from '@xmob/react';" : 'export const observer = view => view;'}
        `;
      }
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
      const isolateSetup =
        source.tracking &&
        this?.environment?.mode === 'build' &&
        'rolldownVersion' in this.meta;
      return (transformer ??= import('./transform.js')).then(({ transform }) =>
        transform(code, source, isolateSetup),
      );
    },
  };
  return plugin;
}

export default xmob;
