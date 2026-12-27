import type { Injector } from './di.js';
import type { Atom, Reaction } from './graph.js';

// Bundles in one realm share the graph and current call stack. Each root owns its services.
export interface Graph {
  context?: Injector;
  fields?: WeakMap<object, Map<any, Atom>>;
  active: Reaction | undefined;
  inBatch: number;
  actions: number;
  isRunningReactions?: boolean;
  enforceActions?: 'never' | 'always' | 'observed';
  pendingReactions: Reaction[];
}
export const $mobx = Symbol.for('@xmob');
// A new graph protocol must not reuse the queue of an incompatible bundle.
export const state: Graph = ((globalThis as any)[Symbol.for('@xmob/2')] ??= {
  actions: 0,
  pendingReactions: [],
  inBatch: 0,
});
