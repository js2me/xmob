import traverse from '@babel/traverse';
import type { TraverseOptions } from '@babel/traverse';
import type { File, Node } from '@babel/types';
import type MagicString from 'magic-string';
import type { Source } from './filter.js';
import { componentAnalysis } from './jsx.js';
import { constructorTasks } from './mount.js';

type Walk = (node: Node, visitors: TraverseOptions) => void;

// Babel 7 publishes the traversal function as a CommonJS default.
const walk =
  (traverse as unknown as { default?: Walk }).default ?? (traverse as unknown as Walk);

export function analyze(ast: File, code: string, source: Source, edit: () => MagicString) {
  const views =
    source.components && componentAnalysis(ast.program, code, source.framework, edit);
  const tasks = source.tasks && constructorTasks(code, edit);
  const visitor: TraverseOptions = views ? views.visitor : {};
  let hasJsx = false;
  let hasDecorator = false;
  if (tasks) visitor.ExpressionStatement = tasks.statement;
  if (source.tracking) {
    visitor.JSXElement = visitor.JSXFragment = () => {
      hasJsx = true;
    };
  }
  if (source.decorators) {
    visitor.Decorator = () => {
      hasDecorator = true;
    };
  }
  walk(ast, visitor);
  if (tasks) tasks.finish();
  if (views) views.finish();
  return { hasJsx, hasDecorator };
}
