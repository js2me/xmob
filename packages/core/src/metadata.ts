import { transaction, isAtom, type Atom, type IAtom, type Lambda } from './graph.js';

export const $mobx = Symbol.for('@xmob/fields/v1');
export const registry: WeakMap<object, Map<any, Atom>> = ((globalThis as any)[$mobx] ??=
  new WeakMap());

const listen =
  (event: 'observed' | 'unobserved') =>
  (target: object, key: PropertyKey | Lambda, fn?: Lambda): Lambda => {
    const atom = getAtom(target, fn && key) as Atom;
    const handlers = (atom[event] ??= new Set());
    const handler = fn ?? (key as Lambda);
    handlers.add(handler);
    return () => {
      handlers.delete(handler);
    };
  };

export const onBecomeObserved = /* @__PURE__ */ listen('observed');
export const onBecomeUnobserved = /* @__PURE__ */ listen('unobserved');

export const getAtom = (target: object, key?: any): IAtom => {
  if (isAtom(target)) return target;
  const atom = registry.get(target)?.get(key ?? $mobx);
  if (!atom) throw Error('No observable');
  return atom;
};

export const administration = (target: object) => {
  return registry.get(target) || registry.set(target, new Map()).get(target)!;
};

export const isObservable = (target: unknown): boolean =>
  isAtom(target) || registry.has(target as object);

export const isObservableProp = (target: object, key: PropertyKey) =>
  !!registry.get(target)?.get(key);

export function trackKeys<T extends object>(
  source: T,
  atom: Atom,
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
        old?.reportChanged();
        atom.reportChanged();
      });
      return true;
    },
    ownKeys(target) {
      atom.reportObserved();
      return Reflect.ownKeys(target);
    },
    has(target, key) {
      atom.reportObserved();
      return key in target;
    },
  });
  const fields = administration(proxy).set($mobx, atom);
  return proxy;
}
