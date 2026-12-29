import { parse, type ParserPlugin } from '@babel/parser';
import type { File } from '@babel/types';
import MagicString from 'magic-string';
import { tryReact } from './jsx-fast.js';
import {
  coreEntry,
  solidEntry,
  solidCjsEntry,
  isSolidEntry,
  vueEntry,
  type Source,
} from './filter.js';

let compiler: Promise<typeof import('vite')> | undefined;
let scoped: Promise<typeof import('./traverse.js')> | undefined;
let types: Promise<typeof import('@babel/types')> | undefined;

export async function transform(code: string, source: Source, rolldownClient: boolean) {
  const { filename, jsx, bind, components, tasks, tracking, decorators } = source;
  const annotated = components && source.framework === 'react' && code.includes('@xmob-helper');
  const plugins: ParserPlugin[] = ['decorators', 'decoratorAutoAccessors'];
  if (jsx) plugins.push('jsx');
  if (/\.[cm]?tsx?$/.test(filename)) plugins.push('typescript');
  const ast = parse(code, {
    sourceType: 'module',
    sourceFilename: filename,
    createParenthesizedExpressions: true,
    attachComment: annotated,
    plugins,
  });

  let output: MagicString | undefined;
  const edit = () => (output ??= new MagicString(code));
  if (bind) bindImports(ast, edit, '@xmob/core', coreEntry, ['component', 'observer']);

  const needsTracking =
    tracking &&
    !ast.program.body.some(
      (node) => node.type === 'ImportDeclaration' && isSolidEntry(node.source.value),
    );
  let hasJsx = false;
  let hasDecorator = false;
  let needsScopes = components || tasks;
  if (components && !tasks && !decorators && !annotated && source.framework === 'react') {
    const { traverseFast } = await (types ??= import('@babel/types'));
    needsScopes = !tryReact(ast, edit, traverseFast);
  }
  if (needsScopes) {
    const { analyze } = await (scoped ??= import('./traverse.js'));
    ({ hasJsx, hasDecorator } = analyze(ast, code, source, edit));
  } else if (needsTracking || decorators) {
    const { traverseFast } = await (types ??= import('@babel/types'));
    traverseFast(ast, (node) => {
      if (node.type === 'JSXElement' || node.type === 'JSXFragment') hasJsx = true;
      if (node.type === 'Decorator') hasDecorator = true;
      if ((!needsTracking || hasJsx) && (!decorators || hasDecorator)) return traverseFast.stop;
    });
  }
  if (needsTracking && hasJsx) {
    const headerEnd = ast.program.directives.at(-1)?.end ?? ast.program.interpreter?.end ?? 0;
    let offset = headerEnd;
    for (const node of ast.program.body) {
      if (node.type !== 'ImportDeclaration') break;
      if (node.importKind === 'type') continue;
      if (node.specifiers.some((s) => s.type !== 'ImportSpecifier' || s.importKind !== 'type'))
        break;
      if (!node.specifiers.length) offset = node.end!;
    }
    // Rolldown can evaluate ESM dependencies before preceding CommonJS initializers.
    const entry = rolldownClient && offset !== headerEnd ? solidCjsEntry : solidEntry;
    edit().appendLeft(offset, `\nimport '${entry}';\n`);
  }

  if (!output && !(decorators && hasDecorator)) return;
  const result = output?.toString() ?? code;
  const map = output?.generateMap({ source: filename, includeContent: true, hires: true });
  if (decorators && hasDecorator) return lowerDecorators(result, filename, map);
  return { code: result, map };
}

export function transformVue(code: string, id: string, component: boolean) {
  const ast = parse(code, {
    sourceType: 'module',
    plugins: ['decorators', 'decoratorAutoAccessors', 'typescript', 'jsx'],
    attachComment: false,
  });
  const output = new MagicString(code);
  bindImports(ast, () => output, 'vue', vueEntry, ['computed', 'watch', 'watchEffect']);
  if (component) {
    const view = ast.program.body.find((node) => node.type === 'ExportDefaultDeclaration');
    if (
      view &&
      !ast.program.body.some(
        (node) => node.type === 'ImportDeclaration' && node.source.value === '@xmob/vue',
      )
    ) {
      let name = '__xmobVue';
      while (code.includes(name)) name += '_';
      output.appendLeft(view.declaration.start!, '/* @__PURE__ */' + name + '(');
      output.prependLeft(view.declaration.end!, ')');
      output.append(`\nimport { bindComponent as ${name} } from '@xmob/vue';\n`);
    }
  }
  if (output.hasChanged())
    return {
      code: output.toString(),
      map: output.generateMap({ source: id, includeContent: true, hires: true }),
    };
}

// Resolve aliases, namespace imports and barrels without rewriting unrelated bindings.
function bindImports(
  ast: File,
  edit: () => MagicString,
  from: string,
  to: string,
  names: string[],
) {
  for (const node of ast.program.body) {
    if (
      node.type !== 'ImportDeclaration' &&
      node.type !== 'ExportNamedDeclaration' &&
      node.type !== 'ExportAllDeclaration'
    )
      continue;
    const source = node.source;
    if (source?.value !== from) continue;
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
        return key && names.includes(key.type === 'Identifier' ? key.name : key.value);
      })
    )
      edit().overwrite(source.start!, source.end!, JSON.stringify(to));
  }
}

// React Refresh and the Solid compiler parse source before Vite lowers TypeScript.
async function lowerDecorators(code: string, filename: string, map?: object) {
  const vite = await (compiler ??= import('vite'));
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
