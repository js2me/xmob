import { fileURLToPath } from 'node:url';
import type { Plugin, PluginOption } from 'vite';
import { coreEntry, solidEntry, filter, selectSource } from './filter.js';

const aliases = {
  mobx: fileURLToPath(new URL('./mobx.js', import.meta.url)),
  'mobx-react-lite': '@xmob/react',
  'mobx-solid': '@xmob/solid',
} as const;

const resolvedCoreEntry = '\0' + coreEntry;
const resolvedSolidEntry = '\0' + solidEntry;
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
  const enabledAliases = (Object.keys(aliases) as (keyof typeof aliases)[]).filter(
    (name) => compat === true || (compat && compat.includes(name)),
  );

  const plugin: Plugin = {
    name: 'xmob',
    enforce: 'pre',
    config(config) {
      if (requested === undefined) framework = hasSolid(config.plugins) ? 'solid' : 'react';
      const adapter = requested !== false && `@xmob/${framework}`;
      return {
        // The initial scan cannot see virtual modules or generated imports.
        // Late optimization can reload a hydrating page and repeat requests.
        optimizeDeps: {
          include: adapter ? [adapter, adapter + '/runtime', '@xmob/core/model'] : [],
        },
        resolve: {
          alias: enabledAliases.map((name) => ({
            find: new RegExp(`^${name}$`),
            replacement: aliases[name],
          })),
          dedupe: [
            '@xmob/core',
            ...(adapter ? [adapter, framework === 'solid' ? 'solid-js' : 'react'] : []),
          ],
        },
      };
    },
  };
  if (requested === false) return plugin;

  plugin.resolveId = {
    filter: { id: /^virtual:xmob\/(?:core|solid-tracking)$/ },
    handler(id) {
      if (id === coreEntry) return resolvedCoreEntry;
      if (framework === 'solid' && id === solidEntry) {
        return { id: resolvedSolidEntry, moduleSideEffects: true };
      }
    },
  };
  plugin.load = {
    filter: { id: /^\x00virtual:xmob\/(?:core|solid-tracking)$/ },
    handler(id) {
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
      return (transformer ??= import('./transform.js')).then(({ transform }) =>
        transform(code, source),
      );
    },
  };
  return plugin;
}

export default xmob;
