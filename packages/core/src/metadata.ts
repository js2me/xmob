import { isArray } from './compare.js';
import {
  state,
  transaction,
  isAtom,
  Atom,
  type KeyedAtom,
  type IAtom,
  type Lambda,
} from './graph.js';
import { AtomKey, GraphKey, fail, hasOwn, defineProperty } from './shared.js';

// Keep collection metadata distinct from arbitrary map entry keys.
export interface Fields extends Map<any, Atom> {
  root?: Atom;
  // Backing object, not the proxy.
  proxy?: object;
  // Exact proxy identity; wrappers retain their own traps.
  view?: object;
  // A record keeps its own key atom if a custom array species wraps it again.
  recordView?: object;
  recordRoot?: KeyedAtom;
}

export const fieldsKey = Symbol.for('@xmob/4/m');
// Store metadata on its owner so bound methods and models can be collected together.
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

export function recordAtom(fields: Fields, create?: boolean): KeyedAtom | undefined {
  if (fields.recordRoot) return fields.recordRoot;
  const owned = fields.view === fields.recordView;
  // Adopt atoms explicitly requested from another bundle through shared metadata.
  if (owned && fields.root) return (fields.recordRoot = fields.root);
  if (create) {
    const atom = (fields.recordRoot = new Atom());
    if (owned) fields.root = atom;
    return atom;
  }
}

export const rootAtom = (fields: Fields): KeyedAtom =>
  fields.recordView && fields.view === fields.recordView
    ? recordAtom(fields, true)!
    : (fields.root ??= new Atom());

export const getAtom = (target: object, key?: any): IAtom => {
  if (isAtom(target)) return target;
  const fields = lookup(target) || fail(5);
  if (key === undefined) return rootAtom(fields);
  let atom = fields.get(key);
  // Explicit map atoms survive between subscriptions; check membership without tracking.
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

export function observeKey(atom: KeyedAtom, key: unknown) {
  if (state[GraphKey.Active]) atom.reportObserved(administration(atom), key);
}

// Batch membership and enumeration notifications independently of value reads.
export const changeKey = (atom: Atom, key: unknown) => {
  lookup(atom)?.get(key)?.reportChanged();
  atom.reportChanged();
};

export function deleteTrackedKey(
  target: object,
  key: PropertyKey,
  fields: Fields,
  atom?: Atom,
) {
  if (!hasOwn(target, key)) return true;
  return (
    Reflect.deleteProperty(target, key) &&
    transaction(() => {
      fields.get(key)?.reportChanged();
      fields.delete(key);
      const index = atom ?? recordAtom(fields);
      if (index) changeKey(index, key);
      return true;
    })
  );
}

export function trackKeys<T extends object>(
  source: T,
  atom: KeyedAtom,
  handlers: ProxyHandler<T>,
): T {
  const fields = administration(source);
  if (fields.recordView) recordAtom(fields);
  fields.root = atom;
  fields.proxy = source;
  return (fields.view = new Proxy(source, {
    ...handlers,
    deleteProperty(target, key) {
      return deleteTrackedKey(target, key, fields, atom);
    },
    ownKeys(target) {
      atom[AtomKey.Read]();
      return Reflect.ownKeys(target);
    },
    has(target, key) {
      if (isArray(target)) atom[AtomKey.Read]();
      else observeKey(atom, key);
      return key in target;
    },
  }));
}
