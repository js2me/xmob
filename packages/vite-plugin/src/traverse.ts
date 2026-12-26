import traverse from '@babel/traverse';
import type { TraverseOptions } from '@babel/traverse';
import type { Node } from '@babel/types';

type Walk = (node: Node, visitors: TraverseOptions) => void;

// Babel 7 publishes the traversal function as a CommonJS default.
export const walk =
  (traverse as unknown as { default?: Walk }).default ?? (traverse as unknown as Walk);
