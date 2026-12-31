import type { ArrowFunctionExpression, File, Node, traverseFast } from '@babel/types';
import type MagicString from 'magic-string';
import { hasHelperSignature } from './props.js';

type Body = ArrowFunctionExpression['body'];

export function wrapBody(output: MagicString, body: Body, wrap: string) {
  if (body.type === 'BlockStatement') {
    const directive = body.directives.at(-1);
    output.appendLeft(directive?.end ?? body.start! + 1, '\nreturn ' + wrap + '{');
    output.prependLeft(body.end! - 1, '\n});\n');
  } else {
    output.appendLeft(body.start!, wrap);
    output.prependLeft(body.end!, ')');
  }
}

export function isTransparent(node: Node | null | undefined) {
  switch (node?.type) {
    case 'ParenthesizedExpression':
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'TSNonNullExpression':
    case 'TSTypeAssertion':
    case 'TSInstantiationExpression':
      return true;
    default:
      return false;
  }
}

function jsx(node: Node | null | undefined): boolean {
  while (node?.type === 'ParenthesizedExpression') node = node.expression;
  return node?.type === 'JSXElement' || node?.type === 'JSXFragment';
}

// Aliased imports and escaped member names require binding-aware transforms.
const needsBindings = new Set([
  'fallback',
  'memo',
  'forwardRef',
  'inject',
  'useObserver',
  'useInjection',
  'useInjectedObserver',
  'useXmobObserver',
]);

function returnsJsx(body: Body) {
  return body.type === 'BlockStatement'
    ? body.body.some(
        (statement) => statement.type === 'ReturnStatement' && jsx(statement.argument),
      )
    : jsx(body);
}

// Only isolated direct JSX returns qualify; other name references need the full visitor.
// Validate the entire file before editing.
export function tryReact(ast: File, edit: () => MagicString, visit: typeof traverseFast) {
  const names = new Map<string, number>();
  const bodies = new Map<string, Body>();
  const complex = visit(ast, (node) => {
    if (node.type === 'ExportDefaultDeclaration') return visit.stop;
    if (node.type === 'StringLiteral') {
      if (needsBindings.has(node.value)) return visit.stop;
      return;
    }
    if (node.type === 'Identifier' || node.type === 'JSXIdentifier') {
      if (needsBindings.has(node.name)) return visit.stop;
      if (/^[A-Z]/.test(node.name)) names.set(node.name, (names.get(node.name) ?? 0) + 1);
      return;
    }
    if (node.type !== 'VariableDeclarator' && node.type !== 'FunctionDeclaration') return;
    const id = node.id;
    if (id?.type !== 'Identifier' || !/^[A-Z]/.test(id.name)) return;
    const fn = node.type === 'VariableDeclarator' ? node.init : node;
    if (!fn) return;
    if (isTransparent(fn)) return visit.stop;
    if (
      fn.type !== 'FunctionDeclaration' &&
      fn.type !== 'ArrowFunctionExpression' &&
      fn.type !== 'FunctionExpression'
    )
      return;
    if (fn.async || fn.generator) return;
    // Unknown parameter types may describe helper signatures.
    if (!returnsJsx(fn.body) || hasHelperSignature(fn.params, id, () => true))
      return visit.stop;
    bodies.set(id.name, fn.body);
  });
  if (complex) return false;
  if (!bodies.size) return true;
  for (const name of bodies.keys()) if (names.get(name) !== 1) return false;
  const output = edit();
  for (const body of bodies.values()) wrapBody(output, body, 'useXmobObserver(() => ');
  output.append("\nimport { useObserver as useXmobObserver } from '@xmob/react';\n");
  return true;
}
