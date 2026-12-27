import { transaction, isAtom, Atom, type KeyedAtom, type IAtom, type Lambda } from './graph.js';
import { $mobx, AtomKey, fail, GraphKey, state } from './shared.js';

export { $mobx };
export const registry = (state[GraphKey.Fields] ??= new WeakMap());

export const administration = (target: object) => {
  return registry.get(target) || registry.set(target, new Map()).get(target)!;
};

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

export const isObservable = (target: unknown): boolean =>
  isAtom(target) || registry.has(target as object);

export const isObservableProp = (target: object, key: PropertyKey) =>
  !!registry.get(target)?.get(key);

export const getAtom = (target: object, key?: any): IAtom => {
  if (isAtom(target)) return target;
  return registry.get(target)?.get(key ?? $mobx) || fail(5);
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
  registry.get(atom)?.get(key)?.reportChanged();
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
  const fields = administration(proxy).set($mobx, atom);
  return proxy;
}
