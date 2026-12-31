import { isArray } from './compare.js';
import { transaction, isAtom, Atom, type KeyedAtom, type IAtom, type Lambda } from './graph.js';
import { AtomKey, fail, hasOwn, defineProperty } from './shared.js';

// The collection itself is separate from entries, which can use any map key.
export interface Fields extends Map<any, Atom> {
  root?: Atom;
  // The backing object of a proxied record or array.
  proxy?: object;
}

export const fieldsKey = Symbol.for('@xmob/4/m');
// Keep metadata on its owner so that a short-lived model and its bound
// methods can be collected together, without a global weak-map entry.
export const lookup = (target: any): Fields | undefined =>
  target != null && hasOwn(target, fieldsKey) ? target[fieldsKey] : undefined;
export const administration = (target: any): Fields =>
  lookup(target) || defineProperty(target, fieldsKey, { value: new Map() })[fieldsKey];

const listen =
  (event: AtomKey.Observed | AtomKey.Unobserved) =>
  (target: object, key: PropertyKey | Lambda, fn?: Lambda): Lambda => {
    const handlers = ((getAtom(target, fn && key) as Atom)[event] ??= new Set()).add(
      (fn ??= key as Lambda),
    );
    return () => {
      handlers.delete(fn!);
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
  if (key === undefined) return (fields.root ??= new Atom());
  let atom = fields.get(key);
  // An explicitly requested map entry lives until deletion, even between
  // subscriptions. Checking membership here must not subscribe the caller.
  if (target instanceof Map && Map.prototype.has.call(target, key)) {
    if (atom) atom[AtomKey.Release] = undefined;
    else fields.set(key, (atom = new Atom()));
  }
  return atom || fail(5);
};

export function createAtom(_name: string, observed?: Lambda, unobserved?: Lambda): IAtom {
  const atom = new Atom();
  if (observed) onBecomeObserved(atom, observed);
  if (unobserved) onBecomeUnobserved(atom, unobserved);
  return atom;
}

// Object membership and map.has share a lazy index, separate from value reads.
// Notify membership and enumeration together in the caller’s batch.
export const changeKey = (atom: Atom, key: unknown) => {
  lookup(atom)?.get(key)?.reportChanged();
  atom.reportChanged();
};

export function trackKeys<T extends object>(
  source: T,
  atom: KeyedAtom,
  handlers: ProxyHandler<T>,
): T {
  const fields = administration(source);
  fields.root = atom;
  fields.proxy = source;
  const proxy = new Proxy(source, {
    ...handlers,
    deleteProperty(target, key) {
      if (!hasOwn(target, key)) return true;
      return (
        Reflect.deleteProperty(target, key) &&
        transaction(() => {
          fields.get(key)?.reportChanged();
          fields.delete(key);
          changeKey(atom, key);
          return true;
        })
      );
    },
    ownKeys(target) {
      atom[AtomKey.Read]();
      return Reflect.ownKeys(target);
    },
    has(target, key) {
      if (isArray(target)) atom[AtomKey.Read]();
      else atom.reportObserved(administration(atom), key);
      return key in target;
    },
  });
  return proxy;
}
