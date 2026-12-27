import type { Injector, Token } from './di.js';
import type { Atom, Reaction } from './graph.js';
import { DEV } from './env.js';

export { DEV };

// These codes also appear in the troubleshooting guide. Keep their IDs stable.
export function fail(
  code: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11,
  token?: Token<unknown>,
): never {
  if (!DEV) throw Error('xmob ' + code);
  const messages = {
    1: 'xmob() needs Vite',
    2: 'Circular reaction',
    3: 'Circular computed',
    4: 'No setter',
    5: 'No observable',
    6: 'Already observable',
    7: 'Already destroyed',
    8: 'No context',
    9: 'Already resolved ',
    10: 'Circular ',
    11: 'No provider ',
  };

  throw Error(messages[code] + (token ? String((token as Function).name ?? token) : ''));
}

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
