import { parse } from '@babel/parser';
import type { File } from '@babel/types';
import MagicString from 'magic-string';
import type { Plugin } from 'vite';
import { observeReactComponents } from './react.js';
import { walk } from './traverse.js';

const aliases = {
  mobx: '@xmob/core',
  'mobx-react-lite': '@xmob/react',
  'mobx-solid': '@xmob/solid',
} as const;

const solidEntry = 'virtual:xmob/solid-tracking';
const resolvedSolidEntry = '\0' + solidEntry;

export interface XmobOptions {
  framework?: 'react' | 'solid' | false;
  compat?: boolean | readonly (keyof typeof aliases)[];
}

export function xmob({ framework = 'react', compat = false }: XmobOptions = {}): Plugin {
  const enabledAliases = (Object.keys(aliases) as (keyof typeof aliases)[]).filter(
    (name) => compat === true || (compat && compat.includes(name)),
  );

  return {
    name: 'xmob',
    enforce: 'pre',
    config() {
      return {
        resolve: {
          alias: enabledAliases.map((name) => ({
            find: new RegExp(`^${name}$`),
            replacement: aliases[name],
          })),
          dedupe: ['@xmob/core'],
        },
      };
    },
    resolveId(id) {
      if (framework === 'solid' && id === solidEntry) {
        return { id: resolvedSolidEntry, moduleSideEffects: true };
      }
    },
    load(id) {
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
          !/\.[jt]sx$/.test(filename)
        ) {
          return;
        }

        const ast = parse(code, {
          sourceType: 'module',
          sourceFilename: filename,
          createParenthesizedExpressions: true,
          plugins: filename.endsWith('.tsx')
            ? ['jsx', 'typescript', 'decorators-legacy']
            : ['jsx', 'decorators-legacy'],
        });
        const output = new MagicString(code);
        if (framework === 'react') {
          const local = observeReactComponents(ast, output);
          if (local)
            output.append(`\nimport { useObserver as ${local} } from '@xmob/react';\n`);
        } else if (
          !ast.program.body.some(
            (node) => node.type === 'ImportDeclaration' && node.source.value === solidEntry,
          ) &&
          containsJsx(ast)
        ) {
          const headerEnd =
            ast.program.directives.at(-1)?.end ?? ast.program.interpreter?.end ?? 0;
          output.appendLeft(headerEnd, `\nimport '${solidEntry}';\n`);
        }

        if (output.hasChanged()) {
          return {
            code: output.toString(),
            map: output.generateMap({ source: filename, includeContent: true, hires: true }),
          };
        }
      },
    },
  };
}

export default xmob;

function containsJsx(ast: File): boolean {
  let found = false;
  walk(ast, {
    noScope: true,
    'JSXElement|JSXFragment'(path) {
      found = true;
      path.stop();
    },
  });
  return found;
}
