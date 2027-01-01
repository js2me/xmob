import { createDevTools, type DevTools } from './devtools.js';
import type { Injector, Token } from './di.js';
import type { Atom, Reaction } from './graph.js';
import { DEV } from './env.js';

export { DEV };

export const errorUrl = (code: number) =>
  'https://js2me.github.io/xmob/errors/' + code + '.html';

// Stable error codes link to docs; omit token names from production.
export const fail: (
  code: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11,
  token?: Token<unknown>,
) => never = (code, token) => {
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
      messages[code] +
        (token ? String((token as Function).name ?? token) : '') +
        '\n' +
        errorUrl(code),
    );
  }
  throw Error('xmob ' + code + '\n' + errorUrl(code));
};

// Inline compact protocol keys consistently in all bundles.
export const enum GraphKey {
  Capturing = 'p',
  Actions = 'n',
  Context = 's',
  Active = 'r',
  Batch = 't',
  Queue = 'q',
  LastWrite = 'w',
  Checking = 'c',
}
export const enum AnnotationKey {
  Wrap = 'f',
}
export const enum ScopeKey {
  Start = 'a',
  Recipe = 'r',
  Scopes = 'c',
  Constructing = 'm',
  Pending = 't',
}
export const enum AtomKey {
  Cursor = 'c',
  Readers = 'h',
  Live = 'a',
  Read = 'g',
  Notify = 'z',
  Observed = 'o',
  Unobserved = 'e',
  Refresh = 'r',
  Release = 'f',
}
export const enum LinkKey {
  Source = 's',
  Target = 't',
  Version = 'v',
  Seen = 'u',
}
export const enum ReactionKey {
  Dirty = 'd',
  Output = 'o',
  Unchanged = 'p',
}

// Bundles share the graph; each root owns its services.
export interface Graph {
  devtools?: DevTools;
  [GraphKey.Capturing]?: true | Reaction['capture'];
  [GraphKey.Context]?: Injector;
  [GraphKey.Active]: Reaction | undefined;
  [GraphKey.Batch]?: Atom[];
  [GraphKey.Actions]: number;
  enforceActions?: 'never' | 'always' | 'observed';
  [GraphKey.Queue]: Reaction[];
  [GraphKey.LastWrite]?: Atom;
  [GraphKey.Checking]?: Atom;
}

export const hasOwn = Object.hasOwn;
export const defineProperty = Object.defineProperty;
export const getPrototypeOf = Object.getPrototypeOf;
export const getOwnPropertyDescriptor = Reflect.getOwnPropertyDescriptor;
export const isFunction = (value: unknown): value is Function => typeof value === 'function';
export const $mobx = Symbol.for('@xmob/5/a');
// Version the shared graph protocol.
export const state: Graph = ((globalThis as any)[Symbol.for('@xmob/5')] ??= {
  [GraphKey.Actions]: 0,
  [GraphKey.Queue]: [],
});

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
