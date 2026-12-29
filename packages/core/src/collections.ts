import { Atom, type KeyedAtom, runInAction, transaction } from './graph.js';
import { fieldsKey, administration, changeKey, trackKeys } from './metadata.js';
import { enhance, type CreateObservableOptions } from './observable.js';
import { isFunction, AtomKey } from './shared.js';

export type IObservableMapInitialValues<K, V> = Iterable<readonly [K, V]> | Record<string, V>;
export type IObservableSetInitialValues<T> = Iterable<T>;

// Derive iterator signatures from the consumer’s lib, including TypeScript 5.5.
export class ObservableMap<K, V> extends Map<K, V> {
  #fields = administration(this);
  #all: KeyedAtom = new Atom();
  // Map hooks follow enumeration and size, independently of individual keys.
  #keysAtom: KeyedAtom = (this.#fields.root = new Atom());

  #options?: CreateObservableOptions;

  constructor(initial?: IObservableMapInitialValues<K, V>, options?: CreateObservableOptions) {
    super();
    this.#options = options;

    if (initial) this.merge(initial);
  }

  override get(key: K) {
    this.#all.reportObserved(this.#fields, key);
    return super.get(key);
  }

  override has(key: K) {
    this.#keysAtom.reportObserved(administration(this.#keysAtom), key);
    return super.has(key);
  }

  #changed(key: K, keys: boolean) {
    transaction(() => {
      this.#fields.get(key)?.reportChanged();
      if (keys) changeKey(this.#keysAtom, key);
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

        // Keep the matching prefix. Move the rest into order without notifying
        // individual get/has readers about a change in iteration order alone.
        const order = super.keys();
        let moved: boolean | undefined;
        for (let [key, value] of next) {
          this.set(key, value);
          if ((moved ||= order.next().value !== key)) {
            // Reinsert the enhanced value, preserving its identity.
            value = super.get(key)!;
            super.delete(key);
            super.set(key, value);
          }
        }
        // All iterators also read the key order. Moving a key alone does not
        // change the value seen by get(key), even in a pending render.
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

const readers = new Set([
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
]);

export function array<T = any>(
  initial: readonly T[] = [],
  options?: CreateObservableOptions,
): IObservableArray<T> {
  const wrappers: Record<string, Function> = {};
  const atom = new Atom();
  // Only a standard array with unmodified index descriptors can bypass the proxy.
  // A prototype is always an object or null, so undefined disables both fast paths.
  let nativePrototype: typeof Array.prototype | undefined = Array.prototype;
  const result = trackKeys(
    initial.map((v) => enhance(v, options)),
    atom,
    {
      // Custom index getters must receive the proxy as their receiver.
      defineProperty(target, key, descriptor) {
        nativePrototype = undefined;
        return Reflect.defineProperty(target, key, descriptor);
      },
      get(target, key, receiver) {
        if (key === 'clear') return () => result.splice(0);
        if (key === 'replace')
          return (values: T[]) => result.splice(0, target.length, ...values);
        if (key === 'remove')
          return (value: T) => {
            const index = target.indexOf(value);
            return index >= 0 && !!result.splice(index, 1);
          };
        const value = Reflect.get(target, key, receiver);
        if (key === fieldsKey) return value;
        // Report one read for the collection. Element callbacks see the proxy.
        // Borrowed and replaced methods retain their original receiver semantics.
        if (
          isFunction(value) &&
          readers.has(key as string) &&
          value === nativePrototype?.[key as keyof typeof Array.prototype]
        )
          return (wrappers[key as string] ??= function (
            this: T[],
            callback: Function,
            arg?: unknown,
          ) {
            if (
              !isFunction(callback) ||
              nativePrototype !== Reflect.getPrototypeOf(target) ||
              this !== result ||
              (key === 'reduce' ? arguments.length === 1 : arg !== undefined)
            )
              return value.apply(this, arguments);
            atom[AtomKey.Read]();
            // Keep the reducer's four-argument callback at its own call site.
            if (key === 'reduce')
              return value.call(
                target,
                (acc: any, item: T, i: number) => callback(acc, item, i, result),
                arg,
              );
            return value.call(target, (item: T, i: number) => callback(item, i, result));
          });
        if (mutators.has(key as string))
          return function () {
            // A native shift only moves already enhanced values. Recheck saved
            // methods at call time. Sparse, non-extensible arrays can fail partway
            // through a shift, so the proxy must report their individual writes.
            return runInAction(() =>
              value.apply(
                target.length &&
                  value === nativePrototype?.shift &&
                  nativePrototype === Reflect.getPrototypeOf(target) &&
                  Object.isExtensible(target) &&
                  receiver === result
                  ? (atom.reportChanged(), target)
                  : receiver,
                arguments,
              ),
            );
          };
        atom[AtomKey.Read]();
        return value;
      },
      set(target, key, value) {
        if (Object.hasOwn(target, key) && value === (target as any)[key]) return true;
        if (!Reflect.set(target, key, enhance(value, options))) return false;
        atom.reportChanged();
        return true;
      },
    },
  ) as IObservableArray<T>;

  return result;
}
