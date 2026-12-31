import { createDevTools, type DevTools } from './devtools.js';
import type { Injector, Token } from './di.js';
import type { Atom, Reaction } from './graph.js';
import { DEV } from './env.js';

export { DEV };

// Stable error codes link to docs; omit token names from production.
export function fail(
  code: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11,
  token?: Token<unknown>,
): never {
  const url = `\nhttps://js2me.github.io/xmob/errors/${code}.html`;
  if (DEV) {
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
    throw Error(
      messages[code] + (token ? String((token as Function).name ?? token) : '') + url,
    );
  }
  throw Error('xmob ' + code + url);
}

// Inline compact protocol keys consistently in all bundles.
export const enum GraphKey {
  Revision = 'v',
  Capturing = 'P',
  Actions = 'n',
  Context = 'S',
  Active = 'R',
  Batch = 'T',
  Queue = 'q',
  LastWrite = 'w',
}
export const enum AnnotationKey {
  Wrap = 'f',
}
export const enum ScopeKey {
  Start = 'a',
  Recipe = 'r',
  Register = 'p',
  Scopes = 'c',
  Constructing = 'm',
  Pending = 't',
}
export const enum AtomKey {
  Primary = 'p',
  Readers = 's',
  Pending = 'b',
  SourceVersion = 'v',
  Epoch = 'i',
  Owner = 'c',
  ReadVersion = 'n',
  Live = 'a',
  Read = 'g',
  Observed = 'j',
  Unobserved = 'e',
  Refresh = 'r',
  Release = 'f',
}
export const enum ReactionKey {
  Tracking = 'y',
  Dirty = 'd',
  Output = 'o',
  Record = 'x',
  Sources = 's',
  Epoch = 'h',
  Count = 'm',
}

// Bundles share the graph; each root owns its services.
export interface Graph {
  [GraphKey.Revision]: 5;
  devtools?: DevTools;
  [GraphKey.Capturing]?: true | Reaction['capture'];
  [GraphKey.Context]?: Injector;
  [GraphKey.Active]: Reaction | undefined;
  [GraphKey.Batch]?: { add(atom: Atom): unknown };
  [GraphKey.Actions]: number;
  enforceActions?: 'never' | 'always' | 'observed';
  [GraphKey.Queue]: Reaction[];
  [GraphKey.LastWrite]?: Atom;
}

export const hasOwn = Object.hasOwn;
export const defineProperty = Object.defineProperty;
export const getPrototypeOf = Object.getPrototypeOf;
export const isFunction = (value: unknown): value is Function => typeof value === 'function';
export const $mobx = Symbol.for('@xmob/5/a');
// Keep the inspector entry stable. Mixing embedded cores from different
// graph revisions is unsupported; a new core rejects an older graph.
export const state: Graph = ((globalThis as any)[Symbol.for('@xmob/4')] ??= {
  [GraphKey.Revision]: 5,
  [GraphKey.Actions]: 0,
  [GraphKey.Queue]: [],
});
if (state[GraphKey.Revision] !== 5) throw Error('Incompatible xmob graph revision');

// The NODE_ENV guard removes devtools; DEV protects direct browser ESM imports.
if (
  DEV &&
  process.env.NODE_ENV !== 'production' &&
  typeof window !== 'undefined' &&
  typeof WeakRef !== 'undefined' &&
  typeof FinalizationRegistry !== 'undefined' &&
  !state.devtools
)
  defineProperty(state, 'devtools', { value: createDevTools(state) });
