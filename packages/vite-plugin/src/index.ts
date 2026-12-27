import { fileURLToPath } from 'node:url';
import { parse, type ParserPlugin } from '@babel/parser';
import type { File } from '@babel/types';
import MagicString from 'magic-string';
import type { Plugin, PluginOption } from 'vite';
import { deferConstructorTasks } from './mount.js';
import { observeReactComponents } from './react.js';
import { walk } from './traverse.js';

const aliases = {
  mobx: fileURLToPath(new URL('./mobx.js', import.meta.url)),
  'mobx-react-lite': '@xmob/react',
  'mobx-solid': '@xmob/solid',
} as const;

const coreEntry = 'virtual:xmob/core';
const resolvedCoreEntry = '\0' + coreEntry;
const solidEntry = 'virtual:xmob/solid-tracking';
const resolvedSolidEntry = '\0' + solidEntry;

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
  let framework = requested ?? 'react';
  const enabledAliases = (Object.keys(aliases) as (keyof typeof aliases)[]).filter(
    (name) => compat === true || (compat && compat.includes(name)),
  );

  return {
    name: 'xmob',
    enforce: 'pre',
    config(config) {
      framework = requested ?? (hasSolid(config.plugins) ? 'solid' : 'react');
      const adapter = framework && `@xmob/${framework}`;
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
    resolveId(id) {
      if (framework && id === coreEntry) return resolvedCoreEntry;
      if (framework === 'solid' && id === solidEntry) {
        return { id: resolvedSolidEntry, moduleSideEffects: true };
      }
    },
    load(id) {
      if (framework && id === resolvedCoreEntry) {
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
    transform: {
      order: 'pre',
      handler(code, id) {
        const [filename, query] = id.split('?', 2);
        if (
          framework === false ||
          filename.startsWith('\0') ||
          /(?:^|[/\\])node_modules[/\\]/.test(filename) ||
          /(?:^|&)\b(?:raw|url|worker|sharedworker)(?:[=&]|$)/.test(query ?? '') ||
          !/\.(?:[jt]sx|[cm]?[jt]s)$/.test(filename) ||
          filename.endsWith('.d.ts')
        ) {
          return;
        }

        const jsx = filename.endsWith('x');
        const mayHaveDecorator = /(?:^|[\s;{])@[$\p{ID_Start}(]/u.test(code);
        const mayHaveTasks =
          code.includes('constructor') && /\b(?:fetch|setTimeout|setInterval)\b/.test(code);
        if (!jsx && !mayHaveTasks && !mayHaveDecorator && !code.includes('@xmob/core')) return;
        const plugins: ParserPlugin[] = ['decorators', 'decoratorAutoAccessors'];
        if (jsx) plugins.push('jsx');
        if (/\.[cm]?tsx?$/.test(filename)) plugins.push('typescript');
        const ast = parse(code, {
          sourceType: 'module',
          sourceFilename: filename,
          createParenthesizedExpressions: true,
          plugins,
        });
        const output = new MagicString(code);
        bindComponents(ast, output);
        if (mayHaveTasks) deferConstructorTasks(ast, output);
        if (jsx && framework === 'react') {
          const local = observeReactComponents(ast, output);
          if (local)
            output.append(`\nimport { useObserver as ${local} } from '@xmob/react';\n`);
        } else if (
          jsx &&
          !ast.program.body.some(
            (node) => node.type === 'ImportDeclaration' && node.source.value === solidEntry,
          ) &&
          contains(ast, 'JSX')
        ) {
          const headerEnd =
            ast.program.directives.at(-1)?.end ?? ast.program.interpreter?.end ?? 0;
          output.appendLeft(headerEnd, `\nimport '${solidEntry}';\n`);
        }

        const map = output.hasChanged()
          ? output.generateMap({ source: filename, includeContent: true, hires: true })
          : undefined;
        if (mayHaveDecorator && contains(ast, 'Decorator')) {
          return lowerDecorators(output.toString(), filename, map);
        }
        if (map) return { code: output.toString(), map };
      },
    },
  };
}

export default xmob;

// Resolve aliases, namespace imports and barrels without rewriting unrelated bindings.
function bindComponents(ast: File, output: MagicString) {
  for (const node of ast.program.body) {
    if (
      node.type !== 'ImportDeclaration' &&
      node.type !== 'ExportNamedDeclaration' &&
      node.type !== 'ExportAllDeclaration'
    )
      continue;
    const source = node.source;
    if (source?.value !== '@xmob/core') continue;
    if (
      node.type === 'ImportDeclaration'
        ? node.importKind === 'type'
        : node.exportKind === 'type'
    )
      continue;
    if (
      node.type === 'ExportAllDeclaration' ||
      node.specifiers.some((specifier) => {
        if (
          specifier.type === 'ImportNamespaceSpecifier' ||
          specifier.type === 'ExportNamespaceSpecifier'
        )
          return true;
        const key =
          specifier.type === 'ImportSpecifier' && specifier.importKind !== 'type'
            ? specifier.imported
            : specifier.type === 'ExportSpecifier' && specifier.exportKind !== 'type'
              ? specifier.local
              : undefined;
        return (
          key &&
          ['component', 'observer'].includes(key.type === 'Identifier' ? key.name : key.value)
        );
      })
    )
      output.overwrite(source.start!, source.end!, JSON.stringify(coreEntry));
  }
}

// React Refresh and the Solid compiler parse source before Vite lowers TypeScript.
async function lowerDecorators(code: string, filename: string, map?: object) {
  const vite = await import('vite');
  // Vite 8 uses Oxc and no longer installs esbuild by default.
  const { transformWithOxc } = vite as { transformWithOxc?: typeof vite.transformWithEsbuild };
  if (transformWithOxc) {
    const options = { sourceType: 'module', jsx: 'preserve', target: 'es2022' } as const;
    return transformWithOxc(code, filename, options, map);
  }
  return vite.transformWithEsbuild(
    code,
    filename,
    { jsx: 'preserve', supported: { decorators: false } },
    map,
  );
}

function contains(ast: File, kind: 'JSX' | 'Decorator'): boolean {
  let found = false;
  walk(ast, {
    noScope: true,
    enter(path) {
      if (
        kind === 'Decorator' ? path.isDecorator() : path.isJSXElement() || path.isJSXFragment()
      ) {
        found = true;
        path.stop();
      }
    },
  });
  return found;
}
