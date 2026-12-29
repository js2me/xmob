import type { Binding, NodePath, TraverseOptions } from '@babel/traverse';
import type {
  ArrowFunctionExpression,
  FunctionDeclaration,
  FunctionExpression,
  Identifier,
  JSXIdentifier,
  MemberExpression,
  Node,
  OptionalMemberExpression,
  Program,
} from '@babel/types';
import type MagicString from 'magic-string';
import { coreEntry } from './filter.js';
import { isTransparent, wrapBody } from './jsx-fast.js';
import { helperSignatures, isReactRenderType } from './props.js';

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

function memberName({ property, computed }: MemberExpression | OptionalMemberExpression) {
  return computed
    ? property.type === 'StringLiteral' && property.value
    : property.type === 'Identifier' && property.name;
}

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
  const name = memberName(callee.node);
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

type Kind = 'confirmed' | 'candidate' | 'observed';

function enclosingWrapper(path: NodePath): {
  value: NodePath;
  kind?: 'observed' | 'confirmed';
} {
  let value = path;
  let kind: 'confirmed' | undefined;
  while (value.parentPath) {
    const parent = value.parentPath;
    if (isTransparent(parent.node)) {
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

function* references(binding: Binding, react: boolean) {
  const bindings = new Set([binding]);
  for (const current of bindings) {
    for (const ref of current.referencePaths) {
      const use = enclosingWrapper(ref);
      yield use;
      // Only follow aliases that preserve the exact function. A wrapper call
      // has its own identity, and a reassigned variable may be unrelated.
      if (!react || !current.constant || use.kind || use.value.key !== 'init') continue;
      const parent = use.value.parentPath;
      if (!parent?.isVariableDeclarator() || parent.node.id.type !== 'Identifier') continue;
      const alias = parent.scope.getBinding(parent.node.id.name);
      if (alias?.constant && alias.kind === 'const') bindings.add(alias);
    }
  }
}

function mapCall(value: NodePath) {
  const parent = value.parentPath;
  if (
    value.listKey !== 'arguments' ||
    (value.key !== 0 && value.key !== 1) ||
    !(parent?.isCallExpression() || parent?.isOptionalCallExpression())
  )
    return;
  const callee = parent.get('callee') as NodePath;
  if (!callee.isMemberExpression() && !callee.isOptionalMemberExpression()) return;
  const method = memberName(callee.node);
  if (value.key === 0) {
    if (method === 'map' || method === 'flatMap') return parent.node;
    return;
  }
  const object = callee.get('object') as NodePath;
  if (
    method === 'from' &&
    object.isIdentifier({ name: 'Array' }) &&
    !object.scope.getBinding('Array')
  )
    return parent.node;
  if (method === 'map' && isImportedCall(object, ['Children'], ['react'])) return parent.node;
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

// A fallback is mounted by the renderer as its own component. Only treat the
// property as a view when the options belong to xmob's component() call.
function isComponentFallback(value: NodePath) {
  const field = value.parentPath;
  if (value.key !== 'value' || !field?.isObjectProperty()) return false;
  const key = field.get('key');
  if (
    !key.isStringLiteral({ value: 'fallback' }) &&
    (field.node.computed || !key.isIdentifier({ name: 'fallback' }))
  )
    return false;
  let options: NodePath = field.parentPath;
  while (options.parentPath && isTransparent(options.parentPath.node))
    options = options.parentPath;
  const call = options.parentPath;
  return (
    options.key === 2 &&
    options.listKey === 'arguments' &&
    call?.isCallExpression() &&
    isImportedCall(call.get('callee'), ['component'], coreModules, false)
  );
}

function isElementType(value: NodePath, react: boolean) {
  const parent = value.parentPath;
  return (
    (value.isJSXIdentifier() && parent?.isJSXOpeningElement()) ||
    isComponentFallback(value) ||
    (react &&
      value.listKey === 'arguments' &&
      value.key === 0 &&
      parent?.isCallExpression() &&
      isImportedCall(parent.get('callee'), ['createElement'], ['react']))
  );
}

function markedHelper(path: NodePath): boolean {
  if (path.node.leadingComments?.some((c) => /^\s*\*?\s*@xmob-helper(?=\s|$)/m.test(c.value)))
    return true;
  const parent = path.parentPath;
  if (
    parent?.isVariableDeclarator() ||
    parent?.isExportDeclaration() ||
    (parent?.isVariableDeclaration() && path.key === 0)
  )
    return markedHelper(parent);
  return false;
}

function componentRole(
  path: Component,
  react: boolean,
  isHelper: ReturnType<typeof helperSignatures>,
): false | Kind | { calls: Node[] } {
  if (path.node.async || path.node.generator) return false;
  const { value, kind } = enclosingWrapper(path);
  if (kind === 'observed') return kind;
  if (isComponentFallback(value)) return 'confirmed';
  const map = mapCall(value);
  if (map) return { calls: [map] };

  const parent = value.parentPath;
  if (!parent) return false;
  const declaration =
    parent.isVariableDeclarator() && value.key === 'init' ? parent : undefined;
  const name =
    declaration?.node.id ?? (path.isFunctionDeclaration() ? path.node.id : undefined);
  const id = name?.type === 'Identifier' ? name : undefined;
  const candidate =
    (parent.isExportDefaultDeclaration() || (id && /^[A-Z]/.test(id.name))) &&
    !(react && markedHelper(value));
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
  for (const use of binding ? references(binding, react) : []) {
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
  if (!candidate || (react && isHelper(parent.scope, path.node, id))) return false;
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
  if (isTransparent(path.node)) {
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
  program: Program,
  code: string,
  framework: 'react' | 'solid',
  edit: () => MagicString,
) {
  const isHelper = helperSignatures(program);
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
        const role = componentRole(path, framework === 'react', isHelper);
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
      while (isTransparent(callee.node)) callee = callee.get('expression') as NodePath;
      if (isImportedCall(callee, ['inject'], injectionModules, false)) {
        current.injections.push(callee.node);
      } else if (
        callee.isMemberExpression() &&
        // Declaring a token or configuring a model needs no current injector.
        !['token', 'model'].includes(memberName(callee.node) || '') &&
        isImportedCall(callee.get('object'), ['inject'], injectionModules, false)
      ) {
        // Retain the method (get, optional, scoped, ...), replacing only the
        // imported binding. Namespace imports and aliases use the same bridge.
        current.injections.push(callee.node.object);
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
      wrapBody(output, path.node.body, wrap);
    }
    for (const [source, helpers] of imports) {
      edit().append('\nimport { ' + [...helpers].join(', ') + " } from '" + source + "';\n");
    }
  }
  return { visitor, finish };
}
