import { parse, type ParserPlugin } from '@babel/parser';
import type { File } from '@babel/types';
import MagicString from 'magic-string';
import type { Rollup } from 'vite';
import { coreEntry, solidEntry, solidSetup, type Source } from './filter.js';

let compiler: Promise<typeof import('vite')> | undefined;
let scoped: Promise<typeof import('./traverse.js')> | undefined;
let types: Promise<typeof import('@babel/types')> | undefined;

export async function transform(
  code: string,
  source: Source,
  isolateSetup: boolean,
): Promise<Rollup.TransformResult> {
  const { filename, jsx, bind, components, tasks, tracking, decorators } = source;
  const plugins: ParserPlugin[] = ['decorators', 'decoratorAutoAccessors'];
  if (jsx) plugins.push('jsx');
  if (/\.[cm]?tsx?$/.test(filename)) plugins.push('typescript');
  const ast = parse(code, {
    sourceType: 'module',
    sourceFilename: filename,
    createParenthesizedExpressions: true,
    attachComment: false,
    plugins,
  });

  let output: MagicString | undefined;
  const edit = () => (output ??= new MagicString(code));
  if (bind) bindComponents(ast, edit);

  const needsTracking =
    tracking &&
    !ast.program.body.some(
      (node) => node.type === 'ImportDeclaration' && node.source.value === solidEntry,
    );
  let hasJsx = false;
  let hasDecorator = false;
  if (components || tasks) {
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
  const setup = needsTracking && hasJsx && insertSolidTracking(ast, edit(), isolateSetup);

  if (!output && !(decorators && hasDecorator)) return;
  const result = output?.toString() ?? code;
  const map = output?.generateMap({ source: filename, includeContent: true, hires: true });
  const transformed =
    decorators && hasDecorator
      ? await lowerDecorators(result, filename, map)
      : { code: result, map };
  return setup ? { ...transformed, meta: { xmobSolidSetup: setup } } : transformed;
}

// Leading side-effect imports can install polyfills needed by the adapter itself.
function insertSolidTracking({ program }: File, output: MagicString, isolateSetup: boolean) {
  let offset = program.directives.at(-1)?.end ?? program.interpreter?.end ?? 0;
  let setup = '';
  for (const node of program.body) {
    if (node.type !== 'ImportDeclaration') break;
    if (node.importKind === 'type') continue;
    if (node.specifiers.length) {
      if (node.specifiers.every((s) => s.type === 'ImportSpecifier' && s.importKind === 'type'))
        continue;
      break;
    }
    offset = node.end!;
    // Rolldown can defer CommonJS require() calls past the adapter's dependencies.
    // Give these imports their own ESM module so they finish before tracking loads.
    if (isolateSetup) {
      setup += output.original.slice(node.start!, offset) + '\n';
      output.remove(node.start!, offset);
    }
  }
  if (setup) output.appendLeft(offset, `\nimport '${solidSetup}';`);
  output.appendLeft(offset, `\nimport '${solidEntry}';\n`);
  return setup;
}

// Resolve aliases, namespace imports and barrels without rewriting unrelated bindings.
function bindComponents(ast: File, edit: () => MagicString) {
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
      edit().overwrite(source.start!, source.end!, JSON.stringify(coreEntry));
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
