import { Atom, type IAtom, type Lambda } from './graph.js';

export const $mobx = Symbol('xmob');
const registry = new WeakMap<object, Map<any, Atom>>();

export function administration(target: object) {
  let fields = registry.get(target);
  if (!fields) {
    fields = new Map();
    registry.set(target, fields);
  }
  return fields;
}

export function isObservable(target: unknown): boolean {
  return target instanceof Atom || registry.has(target as object);
}

export function isObservableProp(target: object, key: PropertyKey) {
  return registry.get(target)?.has(key) ?? false;
}

export function getAtom(target: object, key?: any): IAtom {
  if (target instanceof Atom) return target;
  const atom = registry.get(target)?.get(key ?? $mobx);
  if (!atom) throw new Error('Not observable: ' + String(key));
  return atom;
}

function listen(event: 'observed' | 'unobserved') {
  return (target: object, key: PropertyKey | Lambda, fn?: Lambda): Lambda => {
    const atom = getAtom(target, fn ? key : undefined) as Atom;
    const handlers = (atom[event] ??= new Set());
    const handler = fn ?? (key as Lambda);
    handlers.add(handler);
    return () => handlers.delete(handler);
  };
}

export const onBecomeObserved = /* @__PURE__ */ listen('observed');
export const onBecomeUnobserved = /* @__PURE__ */ listen('unobserved');
