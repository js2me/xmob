import { Atom, type KeyedAtom, runInAction, transaction } from './graph.js';
import { isArray } from './compare.js';
import { type Fields, fieldsKey, administration, changeKey, trackKeys } from './metadata.js';
import { enhance, type CreateObservableOptions } from './observable.js';
import { state, GraphKey, isFunction, AtomKey, hasOwn, getPrototypeOf } from './shared.js';

export type IObservableMapInitialValues<K, V> = Iterable<readonly [K, V]> | Record<string, V>;
export type IObservableSetInitialValues<T> = Iterable<T>;

export class ObservableSet<T> extends Set<T> {
  #atom = (administration(this).root = new Atom());
  #options?: CreateObservableOptions;

  constructor(initial?: Iterable<T>, options?: CreateObservableOptions) {
    super();
    this.#options = options;

    if (initial) this.replace(initial);
  }

  replace(input: Iterable<T>) {
    if (input !== this)
      runInAction(() => {
        this.clear();
        for (const value of input) this.add(value);
      });
    return this;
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

  override keys(): ReturnType<Set<T>['keys']> {
    this.#atom[AtomKey.Read]();
    return super.keys();
  }

  override values(): ReturnType<Set<T>['values']> {
    this.#atom[AtomKey.Read]();
    return super.values();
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
}

// Derive iterator types from the consumer's TypeScript lib.
export class ObservableMap<K, V> extends Map<K, V> {
  declare private [fieldsKey]: Fields;
  // Track key order and size separately from map values.
  #keysAtom: KeyedAtom = (administration(this).root = new Atom());
  #options?: CreateObservableOptions;
  #all: KeyedAtom = new Atom();
  // Membership outlives individual entries, including deletes during the first read.
  #members = administration(this.#keysAtom);

  constructor(initial?: IObservableMapInitialValues<K, V>, options?: CreateObservableOptions) {
    super();
    this.#options = options;

    if (initial) this.merge(initial);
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

        // Preserve the common prefix and move only the remaining entries.
        let order: Iterator<K> | undefined = super.keys();
        for (let [key, value] of next) {
          this.set(key, value);
          if (!order || !Object.is(key, order.next().value)) {
            order = undefined;
            // Reinsert the enhanced value.
            value = super.get(key)!;
            super.delete(key);
            super.set(key, value);
          }
        }
        if (!order) this.#keysAtom.reportChanged();
      });
    return this;
  }

  override has(key: K) {
    this.#keysAtom.reportObserved(this.#members, key);
    return super.has(key);
  }

  override get(key: K) {
    // A staged read records one snapshot and resolves its key when replayed.
    const observer = state[GraphKey.Active];
    if (observer && (observer.capture || this.has(key)))
      this.#all.reportObserved(this[fieldsKey], key);
    return super.get(key);
  }

  #changed(key: K, keys: boolean) {
    transaction(() => {
      const fields = this[fieldsKey];
      fields.get(key)?.reportChanged();
      if (keys) {
        fields.delete(key);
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

  override values(): ReturnType<Map<K, V>['values']> {
    this.#keysAtom[AtomKey.Read]();
    this.#all[AtomKey.Read]();
    return super.values();
  }

  override entries(): ReturnType<Map<K, V>['entries']> {
    this.#keysAtom[AtomKey.Read]();
    this.#all[AtomKey.Read]();
    return super.entries();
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
const descriptor = Reflect.getOwnPropertyDescriptor;
const species = descriptor(Array, Symbol.species)?.get;
// A custom constructor or species can install getters during allocation.
const nativeSpecies = (ctor: unknown) =>
  ctor === Array && species && descriptor(Array, Symbol.species)?.get === species;
const defaultArray = (items: readonly unknown[]) =>
  !hasOwn(items, 'constructor') && nativeSpecies(descriptor(prototype, 'constructor')?.value);

const nativeMethods = new Map<PropertyKey, Function>(
  [
    'slice',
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
  // Read the source method once, including for proxies and getters.
  const map = initial.map;
  const deep = options?.deep !== false;
  let nativePrototype =
    map === nativeMethods.get('map') &&
    isArray(initial) &&
    (deep || (getPrototypeOf(initial) === prototype && defaultArray(initial))) &&
    prototype;
  const convert = (v: T) => enhance(v, options);
  // A proxy can supply a different constructor during native map. Observe that
  // lookup once. A separate proxy target avoids extra descriptor checks on
  // the source. Shallow copies skip this pass and use the proxy for slice.
  const items = Reflect.apply(
    map,
    nativePrototype && deep
      ? new Proxy([], {
          has: (_, key) => key in initial,
          get(_, key) {
            const value = Reflect.get(initial, key);
            if (key === 'constructor') nativePrototype = nativeSpecies(value) && prototype;
            return value;
          },
        })
      : initial,
    [convert],
  ) as T[];
  // Array.prototype.length detects inherited indices.
  const direct = () =>
    nativePrototype === getPrototypeOf(items) &&
    !prototype.length &&
    Object.isExtensible(items);

  const replace = (values: readonly T[]) =>
    runInAction(() => {
      // Snapshot before the first write. Copy without a spread argument limit.
      const next = [...values];
      let count = 0;
      for (const v of next) next[count++] = convert(v);
      const prev = prototype.slice.call(direct() && defaultArray(items) ? items : result);
      // Recheck after slice's species hook; the proxy must report partial writes.
      const rows = direct() ? items : result;
      rows.length = count;
      count = 0;
      for (const v of next) rows[count++] = v;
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
              (key === 'push' ? (args = nativeMethods.get('map')!.call(args, convert)) : target)
                .length &&
              direct()
            ) {
              atom.reportChanged();
              return value.apply(target, args);
            }
            return value.apply(receiver, args);
          });
      if (value && nativePrototype && value === nativeMethods.get(key)) {
        // Both extracting a slice method and invoking it later are observable.
        if (key === 'slice') atom[AtomKey.Read]();
        return (wrappers[key as string] ??= function (
          this: T[],
          first: Function | number,
          arg?: unknown,
        ) {
          // Native methods read length before observation hooks or object bounds
          // can change the array. Keep those reads on the proxy.
          if (
            this === result &&
            !atom[AtomKey.Observed] &&
            direct() &&
            (key === 'slice'
              ? deep &&
                typeof first === 'number' &&
                typeof arg === 'number' &&
                defaultArray(items)
              : isFunction(first) &&
                (key === 'reduce' ? arguments.length > 1 : arg === undefined))
          ) {
            atom[AtomKey.Read]();
            if (!isFunction(first)) return value.call(target, first, arg);
            if (key === 'reduce')
              return value.call(
                target,
                (a: unknown, item: T, i: number) => first(a, item, i, result),
                arg,
              );
            // Keep separate call sites so V8 can specialize reverse searches.
            if (key === 'findLastIndex')
              return value.call(target, (item: T, i: number, _array: T[]) =>
                first(item, i, result),
              );
            if (key === 'findLast')
              return value.call(target, (item: T, i: number, _array: T[]) =>
                first(item, i, result),
              );
            return value.call(target, (item: T, i: number, _array: T[]) =>
              first(item, i, result),
            );
          }
          return value.apply(this, arguments);
        });
      }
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
