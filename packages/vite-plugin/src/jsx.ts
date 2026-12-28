import type { NodePath, TraverseOptions } from '@babel/traverse';
import type {
  ArrowFunctionExpression,
  FunctionDeclaration,
  FunctionExpression,
  Identifier,
  JSXIdentifier,
  Node,
} from '@babel/types';
import type MagicString from 'magic-string';
import { coreEntry } from './filter.js';

type Component = NodePath<ArrowFunctionExpression | FunctionDeclaration | FunctionExpression>;

const coreModules = ['@xmob/core', coreEntry];
const injectionModules = [...coreModules, '@xmob/core/di'];
const observerModules = ['@xmob/react', 'mobx-react-lite', 'mobx-react', ...coreModules];

function isImportedCall(
  callee: NodePath,
  names: string[],
  modules: string[],
  allowGlobal = true,
): boolean {
  if (callee.isIdentifier()) {
    const binding = callee.scope.getBinding(callee.node.name)?.path;
    if (!binding) return allowGlobal && names.includes(callee.node.name);
    if (!binding.isImportSpecifier() || !binding.parentPath.isImportDeclaration()) return false;
    const imported = binding.node.imported;
    return (
      binding.node.importKind !== 'type' &&
      binding.parentPath.node.importKind !== 'type' &&
      modules.includes(binding.parentPath.node.source.value) &&
      names.includes(imported.type === 'Identifier' ? imported.name : imported.value)
    );
  }
  if (!callee.isMemberExpression()) return false;
  const object = callee.get('object');
  const property = callee.get('property');
  const name = callee.node.computed
    ? property.isStringLiteral() && property.node.value
    : property.isIdentifier() && property.node.name;
  if (!name || !names.includes(name) || !object.isIdentifier()) return false;
  const binding = object.scope.getBinding(object.node.name)?.path;
  return (
    (allowGlobal && !binding && object.node.name === 'React' && modules.includes('react')) ||
    !!(
      (binding?.isImportNamespaceSpecifier() ||
        (allowGlobal && binding?.isImportDefaultSpecifier())) &&
      binding.parentPath.isImportDeclaration() &&
      binding.parentPath.node.importKind !== 'type' &&
      modules.includes(binding.parentPath.node.source.value)
    )
  );
}

function isTransparent(path: NodePath<Node | null | undefined>): boolean {
  return (
    path.isParenthesizedExpression() ||
    path.isTSAsExpression() ||
    path.isTSSatisfiesExpression() ||
    path.isTSNonNullExpression() ||
    path.isTSTypeAssertion() ||
    path.isTSInstantiationExpression()
  );
}

function enclosingWrapper(path: NodePath): { value: NodePath; observed: boolean } {
  let value = path;
  while (value.parentPath) {
    const parent = value.parentPath;
    if (isTransparent(parent)) {
      value = parent;
      continue;
    }
    if (!parent.isCallExpression() || value.listKey !== 'arguments') break;
    const callee = parent.get('callee');
    if (value.key === 1 && isImportedCall(callee, ['component'], coreModules)) {
      return { value: parent, observed: true };
    }
    if (value.key !== 0) break;
    if (isImportedCall(callee, ['observer', 'useObserver'], observerModules)) {
      return { value: parent, observed: true };
    }
    if (!isImportedCall(callee, ['memo', 'forwardRef'], ['react'])) break;
    value = parent;
  }
  return { value, observed: false };
}

function componentKind(path: Component): false | 'confirmed' | 'candidate' | 'observed' {
  if (path.node.async || path.node.generator) return false;
  const { value, observed } = enclosingWrapper(path);
  if (observed) return 'observed';

  const parent = value.parentPath;
  const declaration =
    parent?.isVariableDeclarator() && value.key === 'init' ? parent : undefined;
  const id = declaration?.node.id ?? (path.isFunctionDeclaration() ? path.node.id : undefined);
  if (
    !parent?.isExportDefaultDeclaration() &&
    (id?.type !== 'Identifier' || !/^[A-Z]/.test(id.name))
  ) {
    return false;
  }

  if (id?.type === 'Identifier') {
    const binding = (declaration ?? path).scope.getBinding(id.name);
    if (binding?.referencePaths.some((reference) => enclosingWrapper(reference).observed)) {
      return 'observed';
    }
    if (
      binding?.referencePaths.some(
        (ref) => ref.isJSXIdentifier() && ref.parentPath.isJSXOpeningElement(),
      )
    ) {
      return 'confirmed';
    }
  }
  return value.isCallExpression() ? 'confirmed' : 'candidate';
}

function rendersJsx(
  path: NodePath<Node | null | undefined>,
  mapped: Map<Node, NodePath[]>,
  seen: Set<Node>,
): boolean {
  if (!path.node || seen.has(path.node)) return false;
  seen.add(path.node);
  if (path.isJSXElement() || path.isJSXFragment()) return true;
  if (isTransparent(path)) {
    return rendersJsx(path.get('expression') as NodePath, mapped, seen);
  }
  if (path.isConditionalExpression()) {
    return (
      rendersJsx(path.get('consequent'), mapped, seen) ||
      rendersJsx(path.get('alternate'), mapped, seen)
    );
  }
  if (path.isLogicalExpression()) {
    return (
      (path.node.operator !== '&&' && rendersJsx(path.get('left'), mapped, seen)) ||
      rendersJsx(path.get('right'), mapped, seen)
    );
  }
  if (path.isSequenceExpression()) {
    return rendersJsx(path.get('expressions').at(-1)!, mapped, seen);
  }
  if (path.isArrayExpression())
    return path.get('elements').some((element) => rendersJsx(element, mapped, seen));
  if (path.isSpreadElement() || path.isAssignmentExpression()) {
    return rendersJsx(
      path.isSpreadElement() ? path.get('argument') : path.get('right'),
      mapped,
      seen,
    );
  }
  if (path.isIdentifier()) {
    const binding = path.scope.getBinding(path.node.name);
    return !!(
      binding?.constant &&
      binding.path.isVariableDeclarator() &&
      rendersJsx(binding.path.get('init'), mapped, seen)
    );
  }
  if (path.isCallExpression()) {
    const callee = path.get('callee');
    if (isImportedCall(callee, ['createElement'], ['react'])) return true;
    return mapped.get(path.node)?.some((result) => rendersJsx(result, mapped, seen)) ?? false;
  }
  return false;
}

type View = {
  path: Component;
  kind: ReturnType<typeof componentKind>;
  results: NodePath[];
  observed: boolean;
  injections: Node[];
};

export function componentAnalysis(
  code: string,
  framework: 'react' | 'solid',
  edit: () => MagicString,
) {
  const candidates: View[] = [];
  const mapped = new Map<Node, NodePath[]>();
  const identifiers = new Set<string>();
  const stack: (View | undefined)[] = [];
  let current: View | undefined;

  // Calls in nested functions, class fields and parameter defaults are not render calls.
  function suspend() {
    stack.push(current);
    current = undefined;
  }
  function resume() {
    current = stack.pop();
  }
  const visitor: TraverseOptions = {
    Class: { enter: suspend, exit: resume },
    Function: {
      enter(path) {
        suspend();
        if (
          !path.isFunctionDeclaration() &&
          !path.isFunctionExpression() &&
          !path.isArrowFunctionExpression()
        )
          return;
        const kind = componentKind(path);
        const parent = path.parentPath;
        if (!kind) {
          if (path.listKey !== 'arguments' || path.key !== 0 || !parent.isCallExpression())
            return;
          const { callee } = parent.node;
          if (
            callee.type !== 'MemberExpression' ||
            callee.computed ||
            callee.property.type !== 'Identifier' ||
            !['map', 'flatMap'].includes(callee.property.name)
          )
            return;
        }
        const body = path.get('body') as NodePath;
        const results = body.isBlockStatement() ? [] : [body];
        current = { path, kind, results, observed: false, injections: [] };
        if (kind) candidates.push(current);
        else mapped.set(parent.node, results);
      },
      exit: resume,
    },
    ReturnStatement(path) {
      if (current && path.node.argument) current.results.push(path.get('argument') as NodePath);
    },
  };
  if (/inject|useObserver|useInject|\\/.test(code)) {
    visitor.CallExpression = (path) => {
      if (!current?.kind || path.node.start! < current.path.node.body.start!) return;
      let callee = path.get('callee') as NodePath;
      while (isTransparent(callee)) callee = callee.get('expression') as NodePath;
      if (isImportedCall(callee, ['inject'], injectionModules, false)) {
        current.injections.push(callee.node);
      } else if (!current.observed && framework === 'react') {
        current.observed =
          isImportedCall(callee, ['useObserver'], observerModules) ||
          isImportedCall(
            callee,
            ['useInjectedObserver', 'useInjection'],
            ['@xmob/react/runtime'],
          );
      }
    };
  }
  if (/useXmob|__xmobInject|\\/.test(code)) {
    visitor.Identifier = visitor.JSXIdentifier = (
      path: NodePath<Identifier | JSXIdentifier>,
    ) => {
      identifiers.add(path.node.name);
    };
  }

  function unique(base: string) {
    let local = base;
    for (let index = 1; identifiers.has(local); index++) local = base + index;
    return local;
  }

  function finish() {
    if (!candidates.length) return;
    const imports = new Map<string, Set<string>>();
    const read = unique('__xmobInject');
    // A render may refer to a mapped value declared later in the module.
    for (const { path, kind, results, injections, observed } of candidates) {
      const track = framework === 'react' && kind !== 'observed' && !observed;
      if (!track && !injections.length) continue;
      if (kind === 'candidate') {
        const seen = new Set<Node>();
        if (!results.some((result) => rendersJsx(result, mapped, seen))) continue;
      }
      const output = edit();
      // Read the framework context once at the top, even if a lookup is conditional.
      // Keep the call and its arguments in place for Solid's lazy JSX expressions.
      const helper = !injections.length
        ? 'useObserver'
        : track
          ? 'useInjectedObserver'
          : 'useInjection';
      const local = unique(helper.replace('use', 'useXmob'));
      const source = injections.length ? '@xmob/' + framework + '/runtime' : '@xmob/react';
      if (!imports.has(source)) imports.set(source, new Set());
      imports.get(source)!.add(helper + ' as ' + local);
      for (const callee of injections) output.overwrite(callee.start!, callee.end!, read);
      const wrap = local + '(' + (injections.length ? read : '()') + ' => ';
      const body = path.node.body;
      if (body.type === 'BlockStatement') {
        const directive = body.directives.at(-1);
        output.appendLeft(directive?.end ?? body.start! + 1, '\nreturn ' + wrap + '{');
        output.prependLeft(body.end! - 1, '\n});\n');
      } else {
        output.appendLeft(body.start!, wrap);
        output.prependLeft(body.end!, ')');
      }
    }
    for (const [source, helpers] of imports) {
      edit().append('\nimport { ' + [...helpers].join(', ') + " } from '" + source + "';\n");
    }
  }
  return { visitor, finish };
}
