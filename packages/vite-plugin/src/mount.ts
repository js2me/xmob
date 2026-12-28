import type { NodePath } from '@babel/traverse';
import type { Expression, ExpressionStatement, MemberExpression, Node } from '@babel/types';
import type MagicString from 'magic-string';

function unwrap(node: Node): Node {
  switch (node.type) {
    case 'ParenthesizedExpression':
    case 'TSAsExpression':
    case 'TSNonNullExpression':
    case 'TSSatisfiesExpression':
    case 'TSTypeAssertion':
      return unwrap(node.expression);
    default:
      return node;
  }
}

function property({ computed, property }: MemberExpression) {
  if (!computed && property.type === 'Identifier') return property.name;
  if (computed && property.type === 'StringLiteral') return property.value;
}

// Match a discarded result, never an assigned promise, a timer handle or a
// call inside a callback. Only promise methods can extend the fetch chain.
function task(statement: Expression) {
  let expression = unwrap(statement);
  if (expression.type === 'UnaryExpression' && expression.operator === 'void')
    expression = unwrap(expression.argument);
  let call = expression;
  while (call.type === 'CallExpression') {
    const callee = unwrap(call.callee);
    let name: string | undefined;
    let global: string;
    if (callee.type === 'Identifier') {
      global = name = callee.name;
    } else if (callee.type === 'MemberExpression') {
      const object = unwrap(callee.object);
      name = property(callee);
      if (name === 'then' || name === 'catch' || name === 'finally') {
        call = object;
        continue;
      }
      if (object.type !== 'Identifier' || !['window', 'globalThis'].includes(object.name))
        return;
      global = object.name;
    } else return;
    if (
      name === 'fetch' ||
      (call === expression && (name === 'setInterval' || name === 'setTimeout'))
    )
      return { expression, callee, global, name };
    return;
  }
}

export function constructorTasks(code: string, edit: () => MagicString) {
  const imports = new Map<string, string>();
  function unique(base: string) {
    let name = base;
    for (let i = 1; code.includes(name); i++) name = base + i;
    return name;
  }
  const wrap = unique('__xmobRequest');
  return {
    statement(path: NodePath<ExpressionStatement>) {
      const match = task(path.node.expression);
      if (!match || path.scope.getBinding(match.global)) return;
      const constructor = path.findParent((p) => p.isFunction() || p.isStaticBlock());
      if (!constructor?.isClassMethod({ kind: 'constructor' })) return;
      // Babel does not register TypeScript parameter properties as bindings.
      if (
        constructor.node.params.some((param) => {
          if (param.type !== 'TSParameterProperty') return false;
          const id =
            param.parameter.type === 'AssignmentPattern'
              ? param.parameter.left
              : param.parameter;
          return id.type === 'Identifier' && id.name === match.global;
        })
      )
        return;

      const { expression, callee, name } = match;
      const request = name === 'fetch';
      const helper = request ? 'mountFetch' : 'mountTimer';
      const local = imports.get(helper) ?? unique(request ? '__xmobFetch' : '__xmobTimer');
      imports.set(helper, local);
      const output = edit();
      output.appendLeft(expression.start!, local + '(' + (request ? wrap : '()') + ' => ');
      if (request) {
        output.appendLeft(callee.start!, wrap + '(');
        // A custom window.fetch implementation may depend on its receiver.
        output.prependLeft(
          callee.end!,
          callee.type === 'MemberExpression' ? '.bind(' + match.global + '))' : ')',
        );
      }
      output.prependLeft(expression.end!, name === 'setInterval' ? ', true)' : ')');
    },
    finish() {
      if (!imports.size) return;
      const list = Array.from(imports, ([name, local]) => name + ' as ' + local).join(', ');
      edit().append('\nimport { ' + list + " } from '@xmob/core/model';\n");
    },
  };
}
