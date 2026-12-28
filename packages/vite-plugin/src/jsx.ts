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
import { hasHelperSignature, isReactRenderType } from './props.js';

type Component = NodePath<ArrowFunctionExpression | FunctionDeclaration | FunctionExpression>;

const coreModules = ['@xmob/core', coreEntry];
const injectionModules = [...coreModules, '@xmob/core/di'];
const observerModules = ['@xmob/react', 'mobx-react-lite', 'mobx-react', ...coreModules];
const listMethods = new Set([
  'filter',
  'slice',
  'flat',
  'reverse',
  'sort',
  'toReversed',
  'toSorted',
]);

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

type Kind = 'confirmed' | 'candidate' | 'observed';

function enclosingWrapper(path: NodePath): {
  value: NodePath;
  kind?: 'observed' | 'confirmed';
} {
  let value = path;
  let kind: 'confirmed' | undefined;
  while (value.parentPath) {
    const parent = value.parentPath;
    if (isTransparent(parent)) {
      if (
        (parent.isTSAsExpression() || parent.isTSSatisfiesExpression()) &&
        isReactRenderType(parent.node.typeAnnotation, parent.scope)
      )
        kind = 'confirmed';
      value = parent;
      continue;
    }
    if (!parent.isCallExpression() || value.listKey !== 'arguments') break;
    const callee = parent.get('callee');
    if (value.key === 1 && isImportedCall(callee, ['component'], coreModules)) {
      return { value: parent, kind: 'observed' };
    }
    if (value.key !== 0) break;
    if (isImportedCall(callee, ['observer', 'useObserver'], observerModules)) {
      return { value: parent, kind: 'observed' };
    }
    if (!isImportedCall(callee, ['memo', 'forwardRef'], ['react'])) break;
    kind = 'confirmed';
    value = parent;
  }
  return { value, kind };
}

function mapCall(value: NodePath) {
  const parent = value.parentPath;
  if (
    value.listKey !== 'arguments' ||
    value.key !== 0 ||
    !(parent?.isCallExpression() || parent?.isOptionalCallExpression())
  )
    return;
  const { callee } = parent.node;
  if (
    (callee.type === 'MemberExpression' || callee.type === 'OptionalMemberExpression') &&
    !callee.computed &&
    callee.property.type === 'Identifier' &&
    ['map', 'flatMap'].includes(callee.property.name)
  )
    return parent.node;
}

function helperCall(value: NodePath) {
  const parent = value.parentPath;
  if (
    value.key === 'object' &&
    (parent?.isMemberExpression() || parent?.isOptionalMemberExpression()) &&
    !parent.node.computed &&
    parent.node.property.type === 'Identifier' &&
    ['call', 'apply'].includes(parent.node.property.name)
  ) {
    value = parent;
  }
  const call = value.parentPath;
  if (value.key === 'callee' && (call?.isCallExpression() || call?.isOptionalCallExpression()))
    return call.node;
  return mapCall(value);
}

function isElementType(value: NodePath, react: boolean) {
  const parent = value.parentPath;
  return (
    (value.isJSXIdentifier() && parent?.isJSXOpeningElement()) ||
    (react &&
      value.listKey === 'arguments' &&
      value.key === 0 &&
      parent?.isCallExpression() &&
      isImportedCall(parent.get('callee'), ['createElement'], ['react']))
  );
}

function componentRole(path: Component, react: boolean): false | Kind | { calls: Node[] } {
  if (path.node.async || path.node.generator) return false;
  const { value, kind } = enclosingWrapper(path);
  if (kind === 'observed') return kind;
  const map = mapCall(value);
  if (map) return { calls: [map] };

  const parent = value.parentPath;
  if (!parent) return false;
  const declaration =
    parent.isVariableDeclarator() && value.key === 'init' ? parent : undefined;
  const name =
    declaration?.node.id ?? (path.isFunctionDeclaration() ? path.node.id : undefined);
  const id = name?.type === 'Identifier' ? name : undefined;
  const candidate = parent.isExportDefaultDeclaration() || (id && /^[A-Z]/.test(id.name));
  if (!candidate && (!react || !id)) return false;

  // A lowercase helper can supply JSX to a caller but cannot acquire hooks.
  const annotation = id?.typeAnnotation;
  const typed =
    react &&
    annotation?.type === 'TSTypeAnnotation' &&
    isReactRenderType(annotation.typeAnnotation, parent.scope);
  let confirmed =
    candidate && (react ? kind === 'confirmed' || typed : value.isCallExpression());
  const binding = id && parent.scope.getBinding(id.name);
  const calls: Node[] = [];
  for (const ref of binding?.referencePaths ?? []) {
    const use = enclosingWrapper(ref);
    // An existing observer takes precedence even if we saw a JSX tag first.
    if (candidate && use.kind === 'observed') return 'observed';
    if (confirmed) continue;
    if (candidate && ((react && use.kind === 'confirmed') || isElementType(use.value, react))) {
      confirmed = true;
    } else if (react) {
      const call = helperCall(use.value);
      if (call) calls.push(call);
    }
  }
  if (confirmed) return 'confirmed';
  if (calls.length) return { calls };
  if (!candidate || (react && hasHelperSignature(path.node.params, id))) return false;
  return 'candidate';
}

function rendersJsx(
  path: NodePath<Node | null | undefined>,
  callResults: Map<Node, NodePath[]>,
  seen: Set<Node>,
): boolean {
  if (!path.node || seen.has(path.node)) return false;
  seen.add(path.node);
  if (path.isJSXElement() || path.isJSXFragment()) return true;
  if (isTransparent(path)) {
    return rendersJsx(path.get('expression') as NodePath, callResults, seen);
  }
  if (path.isConditionalExpression()) {
    return (
      rendersJsx(path.get('consequent'), callResults, seen) ||
      rendersJsx(path.get('alternate'), callResults, seen)
    );
  }
  if (path.isLogicalExpression()) {
    return (
      (path.node.operator !== '&&' && rendersJsx(path.get('left'), callResults, seen)) ||
      rendersJsx(path.get('right'), callResults, seen)
    );
  }
  if (path.isSequenceExpression()) {
    return rendersJsx(path.get('expressions').at(-1)!, callResults, seen);
  }
  if (path.isArrayExpression())
    return path.get('elements').some((element) => rendersJsx(element, callResults, seen));
  if (path.isSpreadElement() || path.isAssignmentExpression()) {
    return rendersJsx(
      path.isSpreadElement() ? path.get('argument') : path.get('right'),
      callResults,
      seen,
    );
  }
  if (path.isIdentifier()) {
    const binding = path.scope.getBinding(path.node.name);
    return !!(
      binding?.constant &&
      binding.path.isVariableDeclarator() &&
      rendersJsx(binding.path.get('init'), callResults, seen)
    );
  }
  if (path.isCallExpression() || path.isOptionalCallExpression()) {
    const callee = path.get('callee') as NodePath;
    if (isImportedCall(callee, ['createElement'], ['react'])) return true;
    if (
      (callee.isMemberExpression() || callee.isOptionalMemberExpression()) &&
      !callee.node.computed &&
      callee.node.property.type === 'Identifier' &&
      listMethods.has(callee.node.property.name)
    ) {
      return rendersJsx(callee.get('object') as NodePath, callResults, seen);
    }
    return (
      callResults.get(path.node)?.some((result) => rendersJsx(result, callResults, seen)) ??
      false
    );
  }
  return false;
}

type View = {
  path: Component;
  kind: Kind | false;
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
  const callResults = new Map<Node, NodePath[]>();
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
        const role = componentRole(path, framework === 'react');
        if (!role) return;
        const kind = typeof role === 'string' && role;
        const body = path.get('body') as NodePath;
        const results = body.isBlockStatement() ? [] : [body];
        current = { path, kind, results, observed: false, injections: [] };
        if (typeof role === 'string') candidates.push(current);
        else {
          // A helper can return JSX for a component declared earlier in the file.
          for (const call of role.calls) callResults.set(call, results);
        }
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
    // A render may refer to a helper or mapped value declared later in the module.
    for (const { path, kind, results, injections, observed } of candidates) {
      const track = framework === 'react' && kind !== 'observed' && !observed;
      if (!track && !injections.length) continue;
      if (kind === 'candidate') {
        const seen = new Set<Node>();
        if (!results.some((result) => rendersJsx(result, callResults, seen))) continue;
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
