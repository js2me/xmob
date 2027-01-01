import { isArray } from './compare.js';
import { FieldKey, lookup } from './metadata.js';
import type { IComputedValue } from './computed.js';
import { Atom, isAtom, runInAction } from './graph.js';
import { AtomKey, GraphKey, state, defineProperty } from './shared.js';

// Only non-proxied observable objects need explicit enumeration tracking.
function observeKeys<T>(target: T): T {
  const fields = state[GraphKey.Active] && lookup(target);
  if (fields && !fields[FieldKey.Target]) (fields.root ??= new Atom())[AtomKey.Read]();
  return target;
}

export function keys<K>(target: Map<K, unknown>): K[];
export function keys<T>(target: Set<T>): T[];
export function keys(target: readonly unknown[]): number[];
export function keys(target: object): string[];
export function keys(target: any) {
  return target instanceof Map || target instanceof Set || isArray(target)
    ? [...target.keys()]
    : Object.keys(observeKeys(target));
}

export function values<T>(
  target: Map<any, T> | Set<T> | readonly T[] | Record<string, T>,
): T[] {
  return target instanceof Map || target instanceof Set
    ? [...target.values()]
    : Object.values(observeKeys(target));
}

export function entries<K, V>(target: Map<K, V>): [K, V][];
export function entries<T>(target: Set<T>): [T, T][];
export function entries<T>(target: readonly T[]): [number, T][];
export function entries<T>(target: Record<string, T>): [string, T][];
export function entries(target: any) {
  return target instanceof Map || target instanceof Set || isArray(target)
    ? [...target.entries()]
    : Object.entries(observeKeys(target));
}

export function has(target: any, key: any) {
  return target instanceof Map || target instanceof Set ? target.has(key) : key in target;
}

export function get<K, V>(target: Map<K, V>, key: K): V | undefined;
export function get<T, K extends keyof T>(target: T, key: K): T[K];
export function get(target: any, key: any) {
  return target instanceof Map ? target.get(key) : target[key];
}

export function set(target: any, key: any, value?: any): void {
  if (target instanceof Set) target.add(key);
  else if (arguments.length === 2)
    runInAction(() => {
      for (const [k, v] of Object.entries(key)) set(target, k, v);
    });
  else if (target instanceof Map) target.set(key, value);
  else target[key] = value;
}
export function remove(target: any, key: any): void {
  if (target instanceof Map || target instanceof Set) target.delete(key);
  else if (isArray(target)) target.splice(key, 1);
  else delete target[key];
}

export function toJS<T>(value: IComputedValue<T>): T;
export function toJS<T>(value: T): T;
export function toJS<T>(value: T): T {
  const seen = new Map();
  const copy = (item: any): any => {
    const fields = lookup(item);
    const source = fields && fields[FieldKey.View] === item ? fields[FieldKey.Target] : item;
    if (isAtom(source)) {
      if (item.get) return copy(item.get());
    } else if (!fields) return item;
    if (seen.get(item)) return seen.get(item);
    const result: any =
      source instanceof Set
        ? new Set()
        : source instanceof Map
          ? new Map()
          : isArray(source)
            ? Array(item.length)
            : {};
    seen.set(item, result);
    // Snapshot sibling values before descending. A prototype trap can replace a
    // descriptor during instanceof, so check the proxy again after those calls.
    const pairs: [any, unknown][] =
      isArray(item) || (!state[GraphKey.Active] && fields?.[FieldKey.View] === item)
        ? Object.entries(source)
        : entries(item);
    for (const [key, v] of pairs) {
      const value = copy(v);
      if (result instanceof Set) result.add(value);
      else if (result instanceof Map) result.set(key, value);
      else if (!(key in result)) result[key] = value;
      else
        // Bypass inherited setters, including __proto__.
        defineProperty(result, key, {
          value,
          writable: true,
          configurable: true,
          enumerable: true,
        });
    }
    return result;
  };
  return copy(value);
}
