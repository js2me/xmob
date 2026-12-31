import { Atom, type KeyedAtom, runInAction, transaction } from './graph.js';
import { type Fields, fieldsKey, administration, changeKey, trackKeys } from './metadata.js';
import { enhance, type CreateObservableOptions } from './observable.js';
import { isFunction, AtomKey, hasOwn, getPrototypeOf } from './shared.js';

export type IObservableMapInitialValues<K, V> = Iterable<readonly [K, V]> | Record<string, V>;
export type IObservableSetInitialValues<T> = Iterable<T>;

// Derive iterator types from the consumer's TypeScript lib.
export class ObservableMap<K, V> extends Map<K, V> {
  declare private [fieldsKey]: Fields;
  #all: KeyedAtom = new Atom();
  // Track key order and size separately from map values.
  #keysAtom: KeyedAtom = (administration(this).root = new Atom());

  #options?: CreateObservableOptions;

  constructor(initial?: IObservableMapInitialValues<K, V>, options?: CreateObservableOptions) {
    super();
    this.#options = options;

    if (initial) this.merge(initial);
  }

  override get(key: K) {
    this.#all.reportObserved(this[fieldsKey], key);
    return super.get(key);
  }

  override has(key: K) {
    this.#keysAtom.reportObserved(administration(this.#keysAtom), key);
    return super.has(key);
  }

  #changed(key: K, keys: boolean) {
    transaction(() => {
      const fields = this[fieldsKey];
      const entry = fields.get(key);
      entry?.reportChanged();
      if (keys) {
        // An old lookup must not release the entry created by a later insertion.
        if (entry) {
          entry[AtomKey.Release] = undefined;
          fields.delete(key);
        }
        changeKey(this.#keysAtom, key);
      }
      this.#all.reportChanged();
    });
  }

  override set(key: K, value: V) {
    const added = !super.has(key);
    if (added || !Object.is(value, super.get(key))) {
      super.set(key, enhance(value, this.#options));
      this.#changed(key, added);
    }
    return this;
  }

  override delete(key: K) {
    if (!super.delete(key)) return false;
    this.#changed(key, true);
    return true;
  }

  override clear() {
    this.replace([]);
  }

  override keys(): ReturnType<Map<K, V>['keys']> {
    this.#keysAtom[AtomKey.Read]();
    return super.keys();
  }

  override entries(): ReturnType<Map<K, V>['entries']> {
    this.#keysAtom[AtomKey.Read]();
    this.#all[AtomKey.Read]();
    return super.entries();
  }
  override values(): ReturnType<Map<K, V>['values']> {
    this.#keysAtom[AtomKey.Read]();
    this.#all[AtomKey.Read]();
    return super.values();
  }
  override [Symbol.iterator](): ReturnType<Map<K, V>[typeof Symbol.iterator]> {
    return this.entries();
  }
  override forEach(fn: (value: V, key: K, map: Map<K, V>) => void, context?: unknown) {
    this.#keysAtom[AtomKey.Read]();
    this.#all[AtomKey.Read]();
    super.forEach(fn, context);
  }

  override get size() {
    this.#keysAtom[AtomKey.Read]();
    return super.size;
  }

  merge(input: IObservableMapInitialValues<K, V>) {
    runInAction(() => {
      for (const [key, value] of Symbol.iterator in input
        ? input
        : (Object.entries(input) as [K, V][]))
        this.set(key, value);
    });
    return this;
  }

  replace(input: IObservableMapInitialValues<K, V>) {
    if (input !== this)
      runInAction(() => {
        const next = new Map(
          Symbol.iterator in input ? input : (Object.entries(input) as [K, V][]),
        );
        for (const key of super.keys()) if (!next.has(key)) this.delete(key);

        // Reorder keys without invalidating readers of unchanged values.
        const order = super.keys();
        let moved: boolean | undefined;
        for (let [key, value] of next) {
          this.set(key, value);
          if ((moved ||= key !== order.next().value)) {
            // Preserve the enhanced value when reordering.
            value = super.get(key)!;
            super.delete(key);
            super.set(key, value);
          }
        }
        if (moved) this.#keysAtom.reportChanged();
      });
    return this;
  }
}

export class ObservableSet<T> extends Set<T> {
  #atom = (administration(this).root = new Atom());
  #options?: CreateObservableOptions;

  constructor(initial?: Iterable<T>, options?: CreateObservableOptions) {
    super();
    this.#options = options;

    if (initial) this.replace(initial);
  }
  override values(): ReturnType<Set<T>['values']> {
    this.#atom[AtomKey.Read]();
    return super.values();
  }
  override keys(): ReturnType<Set<T>['keys']> {
    return this.values();
  }
  override entries(): ReturnType<Set<T>['entries']> {
    this.#atom[AtomKey.Read]();
    return super.entries();
  }
  override [Symbol.iterator](): ReturnType<Set<T>[typeof Symbol.iterator]> {
    return this.values();
  }
  override forEach(fn: (value: T, key: T, set: Set<T>) => void, context?: unknown) {
    this.#atom[AtomKey.Read]();
    super.forEach(fn, context);
  }

  override get size() {
    this.#atom[AtomKey.Read]();
    return super.size;
  }
  override has(value: T) {
    this.#atom[AtomKey.Read]();
    return super.has(value);
  }

  override add(value: T) {
    if (!super.has(value)) {
      super.add(enhance(value, this.#options));
      this.#atom.reportChanged();
    }
    return this;
  }

  override delete(value: T) {
    if (!super.delete(value)) return false;
    this.#atom.reportChanged();
    return true;
  }

  override clear() {
    if (super.size) {
      super.clear();
      this.#atom.reportChanged();
    }
  }

  replace(input: Iterable<T>) {
    if (input !== this)
      runInAction(() => {
        this.clear();
        for (const value of input) this.add(value);
      });
    return this;
  }
}

export interface IObservableArray<T> extends Array<T> {
  clear(): T[];
  replace(values: readonly T[]): T[];
  remove(value: T): boolean;
}

const mutators = new Set([
  'splice',
  'sort',
  'reverse',
  'copyWithin',
  'push',
  'pop',
  'shift',
  'unshift',
  'fill',
]);

// Use native fast paths only for the saved array methods.
const prototype = Array.prototype;
const nativeMethods = new Map<PropertyKey, Function>(
  [
    'forEach',
    'reduce',
    'some',
    'every',
    'find',
    'findIndex',
    'findLast',
    'findLastIndex',
    'map',
    'filter',
    'shift',
    'push',
  ].map((key) => [key, prototype[key as keyof typeof prototype] as Function]),
);

export function array<T = any>(
  initial: readonly T[] = [],
  options?: CreateObservableOptions,
): IObservableArray<T> {
  const wrappers: Record<string, Function> = {};
  const atom = new Atom();
  // Custom map/species hooks may create accessors before the proxy exists.
  // Avoid invoking getters during detection. Array.prototype.length detects inherited indices.
  let nativePrototype =
    prototype === getPrototypeOf(initial) &&
    !hasOwn(initial, 'map') &&
    !hasOwn(initial, 'constructor') &&
    prototype.map === nativeMethods.get('map') &&
    prototype;
  const convert = (v: T) => enhance(v, options);
  const items = initial.map(convert);

  const replace = (values: readonly T[]) =>
    runInAction(() => {
      // Snapshot for replace(self); indexed copies avoid argument limits.
      const next = [...values];
      let count: number;
      for (count = 0; count < next.length; count++) next[count] = convert(next[count]);
      const prev = prototype.slice.call(
        nativePrototype === getPrototypeOf(items) && !prototype.length ? items : result,
      );
      // Recheck after slice's species hook; the proxy must report partial writes.
      const rows =
        nativePrototype === getPrototypeOf(items) &&
        !prototype.length &&
        Object.isExtensible(items)
          ? items
          : result;
      rows.length = count;
      for (count = 0; count < next.length; count++) rows[count] = next[count];
      if (count || prev.length) atom.reportChanged();
      return prev;
    });
  const result = trackKeys(items, atom, {
    get(target, key, receiver) {
      if (key === 'clear') return () => result.splice(0);
      if (key === 'replace') return replace;
      if (key === 'remove')
        return (value: T) => {
          const index = target.indexOf(value);
          return index >= 0 && !!result.splice(index, 1);
        };
      const value = Reflect.get(target, key, receiver);
      if (key === fieldsKey) return value;
      // Only native push/shift can bypass the proxy; conversion may mutate the array.
      if (mutators.has(key as string))
        return (...args: T[]) =>
          runInAction(() => {
            if (
              value &&
              value === nativeMethods.get(key) &&
              receiver === result &&
              (key === 'push'
                ? (args = nativeMethods.get('map')!.call(args, convert)).length
                : target.length) &&
              nativePrototype === getPrototypeOf(items) &&
              !prototype.length &&
              Object.isExtensible(items)
            ) {
              atom.reportChanged();
              return value.apply(target, args);
            }
            return value.apply(receiver, args);
          });
      // Track once and pass the proxy to callbacks; other call forms use the native path.
      if (value && nativePrototype && value === nativeMethods.get(key))
        return (wrappers[key as string] ??= function (
          this: T[],
          callback: Function,
          arg?: unknown,
        ) {
          if (
            this === result &&
            nativePrototype === getPrototypeOf(items) &&
            !prototype.length &&
            isFunction(callback) &&
            (key === 'reduce' ? arguments.length > 1 : arg === undefined)
          ) {
            atom[AtomKey.Read]();
            if (key === 'reduce')
              return value.call(
                target,
                (a: unknown, item: T, i: number) => callback(a, item, i, result),
                arg,
              );
            return value.call(target, (item: T, i: number, _array: T[]) =>
              callback(item, i, result),
            );
          }
          return value.apply(this, arguments);
        });
      atom[AtomKey.Read]();
      return value;
    },
    set(target, key, value) {
      if (hasOwn(target, key) && value === (target as any)[key]) return true;
      if (!Reflect.set(target, key, convert(value))) return false;
      atom.reportChanged();
      return true;
    },
    // Custom index getters must receive the proxy as their receiver.
    defineProperty(target, key, descriptor) {
      nativePrototype = false;
      return Reflect.defineProperty(target, key, descriptor);
    },
  }) as IObservableArray<T>;

  return result;
}
