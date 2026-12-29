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
  selectVue,
  vueEntry,
  vueFilter,
} from './filter.js';

const aliases = {
  mobx: fileURLToPath(new URL('./mobx.js', import.meta.url)),
  'mobx-react-lite': '@xmob/react',
  'mobx-solid': '@xmob/solid',
} as const;

const resolvedCoreEntry = '\0' + coreEntry;
const resolvedVueEntry = '\0' + vueEntry;
const resolvedSolidEntry = '\0' + solidEntry;
const resolvedSolidCjsEntry = '\0' + solidCjsEntry;
let transformer: Promise<typeof import('./transform.js')> | undefined;

export interface XmobOptions {
  framework?: 'react' | 'solid' | 'vue' | false;
  compat?: boolean | readonly (keyof typeof aliases)[];
}

function hasPlugin(name: string, plugins: PluginOption[] = []): boolean {
  return plugins.some((plugin) =>
    Array.isArray(plugin)
      ? hasPlugin(name, plugin)
      : !!plugin && 'name' in plugin && plugin.name === name,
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
    enforce: framework === 'vue' ? 'post' : 'pre',
    config(config, env) {
      const adapter = requested !== false && `@xmob/${framework}`;
      const dedupe = new Set(['@xmob/core']);
      if (adapter) {
        dedupe.add(adapter);
        dedupe.add(framework === 'solid' ? 'solid-js' : framework);
      }
      for (const { name, replacement } of enabled) if (name !== 'mobx') dedupe.add(replacement);
      const defaults = {
        // The initial scan cannot see virtual modules or generated imports.
        // Late optimization can reload a hydrating page and repeat requests.
        optimizeDeps: {
          include: !adapter
            ? []
            : framework === 'vue'
              ? [adapter, 'vue', '@xmob/core']
              : [adapter, adapter + '/runtime', '@xmob/core/model'],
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
    filter: { id: /^virtual:xmob\/(?:core|vue|solid-tracking(?:\.cjs)?)$/ },
    handler(id) {
      if (framework === 'vue') return id === vueEntry ? resolvedVueEntry : undefined;
      if (id === coreEntry) return resolvedCoreEntry;
      if (framework === 'solid' && isSolidEntry(id)) {
        return { id: '\0' + id, moduleSideEffects: true };
      }
    },
  };
  plugin.load = {
    filter: { id: /^\x00virtual:xmob\/(?:core|vue|solid-tracking(?:\.cjs)?)$/ },
    handler(id) {
      if (framework === 'vue') {
        if (id === resolvedVueEntry)
          return "export * from 'vue'; export { computed, watch, watchEffect } from '@xmob/vue';";
        return;
      }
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
  // A linked workspace adapter can live outside node_modules. It must import Vue itself.
  let vueAdapter: string | undefined;
  plugin.buildStart = async function () {
    if (framework === 'vue') vueAdapter = (await this.resolve('@xmob/vue'))?.id;
  };
  const vueTransform: Plugin['transform'] = {
    filter: vueFilter,
    handler(code, id, options) {
      if (options?.ssr || id === vueAdapter) return;
      const source = selectVue(code, id);
      if (!source) return;
      return (transformer ??= import('./transform.js')).then(({ transformVue }) =>
        transformVue(code, id, source === 'component'),
      );
    },
  };
  const jsxTransform: Plugin['transform'] = {
    order: 'pre',
    filter,
    handler(code, id) {
      if (framework === 'vue') return;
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
  plugin.transform = framework === 'vue' ? vueTransform : jsxTransform;
  if (requested === undefined) {
    // Vite sorts plugins after apply, before config. Vue needs the compiled SFC
    // after vite:vue but before the dev server resolves newly added imports.
    plugin.apply = ({ plugins }) => {
      framework = hasPlugin('solid', plugins)
        ? 'solid'
        : hasPlugin('vite:vue', plugins)
          ? 'vue'
          : 'react';
      plugin.enforce = framework === 'vue' ? 'post' : 'pre';
      plugin.transform = framework === 'vue' ? vueTransform : jsxTransform;
      return true;
    };
  }
  return plugin;
}

export default xmob;
