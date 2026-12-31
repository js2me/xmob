import { isArray } from './compare.js';
import { lookup, rootAtom } from './metadata.js';
import type { IComputedValue } from './computed.js';
import { isAtom, runInAction } from './graph.js';
import { AtomKey, GraphKey, state, defineProperty, getPrototypeOf } from './shared.js';

// Only non-proxied observable objects need explicit enumeration tracking.
function observeKeys<T>(target: T): T {
  const fields = state[GraphKey.Active] && lookup(target);
  if (fields && !fields.proxy) rootAtom(fields)[AtomKey.Read]();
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

const enumerable = Object.prototype.propertyIsEnumerable;
const nativeArray = Array;
const objectPrototype = Object.prototype;
export function toJS<T>(value: IComputedValue<T>): T;
export function toJS<T>(value: T): T;
export function toJS<T>(value: T): T {
  const seen = new Map();
  const copy = (item: any): any => {
    if (item == null || (typeof item !== 'object' && typeof item !== 'function')) return item;
    const atom = isAtom(item);
    const fields = atom ? undefined : lookup(item);
    if (!atom && !fields) return item;
    if (atom && item.get) return copy(item.get());
    const previous = seen.get(item);
    if (previous) return previous;
    const set = item instanceof Set;
    const map = item instanceof Map;
    const array = isArray(item);
    const native = array && Array === nativeArray;
    const result: any = set ? new Set() : map ? new Map() : array ? Array(item.length) : {};
    seen.set(item, result);
    let pairs: [any, any][];
    if (set || map) pairs = [...item.entries()];
    else if (fields && fields.view === item) {
      // The array proxy only wraps lowercase method names. Other keys read the same
      // backing property with the original receiver, then track the root atom.
      const source = fields.proxy!;
      const root = state[GraphKey.Active] ? rootAtom(fields) : fields.root;
      root?.[AtomKey.Read]();
      const names = Object.getOwnPropertyNames(source);
      // Compact the dense native key list in place: no extra array or inherited index setters.
      pairs = names as unknown as [any, any][];
      let count = 0;
      for (let i = 0; i < names.length; i++) {
        const key = names[i];
        if (!enumerable.call(source, key)) continue;
        const direct = !array || key < 'a';
        const value = direct ? Reflect.get(source, key, item) : (item as any)[key];
        if (array && direct) root?.[AtomKey.Read]();
        pairs[count++] = [key, value];
      }
      pairs.length = count;
    } else pairs = Object.entries(array ? item : observeKeys(item));
    for (const [k, v] of pairs) {
      if (set) result.add(copy(v));
      else if (map) result.set(k, copy(v));
      else {
        const value = copy(v);
        // Only use assignment on ordinary outputs without an inherited property.
        // Recheck the array prototype after recursive getters have run.
        if (
          (!array || (native && getPrototypeOf(nativeArray.prototype) === objectPrototype)) &&
          !(k in result)
        )
          result[k] = value;
        else
          defineProperty(result, k as PropertyKey, {
            value,
            writable: true,
            configurable: true,
            enumerable: true,
          });
      }
    }
    return result;
  };
  return copy(value);
}
