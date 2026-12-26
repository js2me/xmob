import type { NodePath } from '@babel/traverse';
import type {
  ArrowFunctionExpression,
  File,
  FunctionDeclaration,
  FunctionExpression,
  Node,
} from '@babel/types';
import type MagicString from 'magic-string';
import { walk } from './traverse.js';

type Component = NodePath<ArrowFunctionExpression | FunctionDeclaration | FunctionExpression>;

const coreModules = ['@xmob/core', 'virtual:xmob/core'];
const observerModules = ['@xmob/react', 'mobx-react-lite', 'mobx-react', ...coreModules];

function isImportedCall(callee: NodePath, names: string[], modules: string[]): boolean {
  if (callee.isIdentifier()) {
    const binding = callee.scope.getBinding(callee.node.name)?.path;
    if (!binding) return names.includes(callee.node.name);
    if (!binding.isImportSpecifier() || !binding.parentPath.isImportDeclaration()) return false;
    const imported = binding.node.imported;
    return (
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
    (!binding && object.node.name === 'React' && modules.includes('react')) ||
    !!(
      (binding?.isImportNamespaceSpecifier() || binding?.isImportDefaultSpecifier()) &&
      binding.parentPath.isImportDeclaration() &&
      modules.includes(binding.parentPath.node.source.value)
    )
  );
}

function isTransparent(path: NodePath): boolean {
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
    if (isImportedCall(callee, ['observer'], observerModules)) {
      return { value: parent, observed: true };
    }
    if (!isImportedCall(callee, ['memo', 'forwardRef'], ['react'])) break;
    value = parent;
  }
  return { value, observed: false };
}

function componentKind(path: Component): false | 'confirmed' | 'candidate' {
  if (path.node.async || path.node.generator) return false;
  const { value, observed } = enclosingWrapper(path);
  if (observed) return false;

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
      return false;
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

function rendersJsx(path: NodePath<Node | null | undefined>, seen: Set<Node>): boolean {
  if (!path.node || seen.has(path.node)) return false;
  seen.add(path.node);
  if (path.isJSXElement() || path.isJSXFragment()) return true;
  if (
    path.isParenthesizedExpression() ||
    path.isTSAsExpression() ||
    path.isTSSatisfiesExpression() ||
    path.isTSNonNullExpression() ||
    path.isTSTypeAssertion() ||
    path.isTSInstantiationExpression()
  ) {
    return rendersJsx(path.get('expression') as NodePath, seen);
  }
  if (path.isConditionalExpression()) {
    return rendersJsx(path.get('consequent'), seen) || rendersJsx(path.get('alternate'), seen);
  }
  if (path.isLogicalExpression()) {
    return (
      (path.node.operator !== '&&' && rendersJsx(path.get('left'), seen)) ||
      rendersJsx(path.get('right'), seen)
    );
  }
  if (path.isSequenceExpression()) {
    return rendersJsx(path.get('expressions').at(-1)!, seen);
  }
  if (path.isArrayExpression())
    return path.get('elements').some((element) => rendersJsx(element, seen));
  if (path.isSpreadElement() || path.isAssignmentExpression()) {
    return rendersJsx(path.isSpreadElement() ? path.get('argument') : path.get('right'), seen);
  }
  if (path.isIdentifier()) {
    const binding = path.scope.getBinding(path.node.name);
    return !!(
      binding?.constant &&
      binding.path.isVariableDeclarator() &&
      rendersJsx(binding.path.get('init'), seen)
    );
  }
  if (path.isCallExpression()) {
    const callee = path.get('callee');
    if (isImportedCall(callee, ['createElement'], ['react'])) return true;
    const callback = path.get('arguments')[0];
    if (
      callee.isMemberExpression({ computed: false }) &&
      callee.node.property.type === 'Identifier' &&
      ['map', 'flatMap'].includes(callee.node.property.name) &&
      (callback?.isArrowFunctionExpression() || callback?.isFunctionExpression())
    ) {
      return inspectBody(callback.get('body') as NodePath, seen).jsx;
    }
  }
  return false;
}

function inspectBody(
  body: NodePath,
  seen = new Set<Node>(),
): { jsx: boolean; observed: boolean } {
  let jsx = !body.isBlockStatement() && rendersJsx(body, seen);
  let observed =
    body.isCallExpression() &&
    isImportedCall(body.get('callee'), ['useObserver'], observerModules);
  body.traverse({
    Function(path) {
      path.skip();
    },
    ReturnStatement(path) {
      if (!jsx) jsx = rendersJsx(path.get('argument'), seen);
    },
    CallExpression(path) {
      if (!observed)
        observed = isImportedCall(path.get('callee'), ['useObserver'], observerModules);
    },
  });
  return { jsx, observed };
}

export function observeReactComponents(ast: File, output: MagicString): string | undefined {
  const components: Component[] = [];
  const identifiers = new Set<string>();
  walk(ast, {
    Identifier(path) {
      identifiers.add(path.node.name);
    },
    JSXIdentifier(path) {
      identifiers.add(path.node.name);
    },
    Function(path) {
      if (
        path.isFunctionDeclaration() ||
        path.isFunctionExpression() ||
        path.isArrowFunctionExpression()
      ) {
        const kind = componentKind(path);
        if (!kind) return;
        const { jsx, observed } = inspectBody(path.get('body') as NodePath);
        if ((jsx || kind === 'confirmed') && !observed) components.push(path);
      }
    },
  });
  if (!components.length) return;

  const base = 'useXmobObserver';
  let local = base;
  for (let index = 1; identifiers.has(local); index++) local = base + index;

  for (const path of components) {
    const body = path.node.body;
    if (body.type === 'BlockStatement') {
      const directive = body.directives.at(-1);
      output.appendLeft(directive?.end ?? body.start! + 1, `\nreturn ${local}(() => {`);
      output.prependLeft(body.end! - 1, '\n});\n');
    } else {
      output.appendLeft(body.start!, `${local}(() => `);
      output.prependLeft(body.end!, ')');
    }
  }
  return local;
}
