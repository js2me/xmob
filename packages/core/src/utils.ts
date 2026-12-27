import { isObservable } from './metadata.js';
import type { IComputedValue } from './computed.js';
import { isAtom, runInAction } from './graph.js';

export function keys<K>(target: Map<K, unknown>): K[];
export function keys<T>(target: Set<T>): T[];
export function keys(target: readonly unknown[]): number[];
export function keys(target: object): string[];
export function keys(target: any) {
  return target instanceof Map || target instanceof Set || Array.isArray(target)
    ? [...target.keys()]
    : Object.keys(target);
}

export function values<T>(
  target: Map<any, T> | Set<T> | readonly T[] | Record<string, T>,
): T[] {
  return target instanceof Map || target instanceof Set
    ? [...target.values()]
    : Object.values(target);
}

export function entries<K, V>(target: Map<K, V>): [K, V][];
export function entries<T>(target: Set<T>): [T, T][];
export function entries<T>(target: readonly T[]): [number, T][];
export function entries<T>(target: Record<string, T>): [string, T][];
export function entries(target: any) {
  return target instanceof Map || target instanceof Set || Array.isArray(target)
    ? [...target.entries()]
    : Object.entries(target);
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
  else if (Array.isArray(target)) target.splice(key, 1);
  else delete target[key];
}

export function toJS<T>(value: IComputedValue<T>): T;
export function toJS<T>(value: T): T;
export function toJS<T>(value: T): T {
  const seen = new Map();
  function copy(item: any): any {
    if (!isObservable(item)) return item;
    if (isAtom(item) && 'get' in item) return copy((item.get as () => unknown)());
    if (seen.has(item)) return seen.get(item);
    const result: any =
      item instanceof Set
        ? new Set()
        : item instanceof Map
          ? new Map()
          : Array.isArray(item)
            ? Array(item.length)
            : {};
    seen.set(item, result);
    // Preserve the length and copy only present indices and custom keys.
    for (const [k, v] of Array.isArray(item) ? Object.entries(item) : entries(item)) {
      if (item instanceof Set) result.add(copy(v));
      else if (item instanceof Map) result.set(k, copy(v));
      else {
        // Assignment would invoke inherited setters such as __proto__.
        Object.defineProperty(result, k as PropertyKey, {
          value: copy(v),
          enumerable: true,
          writable: true,
          configurable: true,
        });
      }
    }
    return result;
  }
  return copy(value);
}
