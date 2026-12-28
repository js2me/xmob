import { transaction, isAtom, Atom, type KeyedAtom, type IAtom, type Lambda } from './graph.js';
import { AtomKey, fail } from './shared.js';

// The collection itself is separate from entries, which can use any map key.
export interface Fields extends Map<any, Atom> {
  root?: Atom;
}

export const fieldsKey = Symbol.for('@xmob/4/m');
// Keep metadata on its owner so that a short-lived model and its bound
// methods can be collected together, without a global weak-map entry.
export const lookup = (target: any): Fields | undefined =>
  target && Object.hasOwn(target, fieldsKey) ? target[fieldsKey] : undefined;
export const administration = (target: any): Fields =>
  lookup(target) || Object.defineProperty(target, fieldsKey, { value: new Map() })[fieldsKey];

const listen =
  (event: AtomKey.Observed | AtomKey.Unobserved) =>
  (target: object, key: PropertyKey | Lambda, fn?: Lambda): Lambda => {
    const atom = getAtom(target, fn && key) as Atom;
    const handlers = (atom[event] ??= new Set());
    const handler = fn ?? (key as Lambda);
    handlers.add(handler);
    return () => {
      handlers.delete(handler);
    };
  };

export const onBecomeObserved = /* @__PURE__ */ listen(AtomKey.Observed);
export const onBecomeUnobserved = /* @__PURE__ */ listen(AtomKey.Unobserved);

export const isObservable = (target: unknown): boolean => isAtom(target) || !!lookup(target);

export const isObservableProp = (target: object, key: PropertyKey) =>
  !!lookup(target)?.get(key);

export const getAtom = (target: object, key?: any): IAtom => {
  if (isAtom(target)) return target;
  const fields = lookup(target) || fail(5);
  return key === undefined ? (fields.root ??= new Atom()) : fields.get(key) || fail(5);
};

export function createAtom(_name: string, observed?: Lambda, unobserved?: Lambda): IAtom {
  const atom = new Atom();
  if (observed) onBecomeObserved(atom, observed);
  if (unobserved) onBecomeUnobserved(atom, unobserved);
  return atom;
}

// Object membership and map.has share a lazy index, separate from value reads.
// Notify the old value, membership and enumeration together in the caller’s batch.
export function changeKey(atom: Atom, key: unknown, previous?: Atom) {
  previous?.reportChanged();
  lookup(atom)?.get(key)?.reportChanged();
  atom.reportChanged();
}

export function trackKeys<T extends object>(
  source: T,
  atom: KeyedAtom,
  handlers: ProxyHandler<T>,
): T {
  const proxy = new Proxy(source, {
    ...handlers,
    deleteProperty(target, key) {
      if (!Object.hasOwn(target, key)) return true;
      if (!Reflect.deleteProperty(target, key)) return false;
      transaction(() => {
        const old = fields.get(key);
        fields.delete(key);
        changeKey(atom, key, old);
      });
      return true;
    },
    ownKeys(target) {
      atom.reportObserved();
      return Reflect.ownKeys(target);
    },
    has(target, key) {
      atom.reportObserved(Array.isArray(target) ? undefined : administration(atom), key);
      return key in target;
    },
  });
  const fields = administration(source);
  fields.root = atom;
  return proxy;
}
