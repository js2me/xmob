import { Atom, type KeyedAtom, runInAction, transaction } from './graph.js';
import { fieldsKey, administration, changeKey, trackKeys } from './metadata.js';
import { enhance, type CreateObservableOptions } from './observable.js';
import { GraphKey, state } from './shared.js';

export type IObservableMapInitialValues<K, V> = Iterable<readonly [K, V]> | Record<string, V>;
export type IObservableSetInitialValues<T> = Iterable<T>;

// Derive iterator signatures from the consumer’s lib, including TypeScript 5.5.
export class ObservableMap<K, V> extends Map<K, V> {
  #all: KeyedAtom = new Atom();
  #fields = administration(this);
  #keysAtom: KeyedAtom = new Atom();

  #options?: CreateObservableOptions;

  constructor(initial?: IObservableMapInitialValues<K, V>, options?: CreateObservableOptions) {
    super();
    this.#options = options;

    this.#fields.root = this.#all;
    if (initial) this.merge(initial);
  }

  override get(key: K) {
    if (state[GraphKey.Active]) this.#all.reportObserved(this.#fields, key);
    return super.get(key);
  }

  override has(key: K) {
    if (state[GraphKey.Active])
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
    this.#keysAtom.reportObserved();
    return super.keys();
  }
  override entries(): ReturnType<Map<K, V>['entries']> {
    this.#all.reportObserved();
    return super.entries();
  }
  override values(): ReturnType<Map<K, V>['values']> {
    this.#all.reportObserved();
    return super.values();
  }
  override [Symbol.iterator](): ReturnType<Map<K, V>[typeof Symbol.iterator]> {
    return this.entries();
  }
  override forEach(fn: (value: V, key: K, map: Map<K, V>) => void, context?: unknown) {
    this.#all.reportObserved();
    super.forEach(fn, context);
  }

  override get size() {
    this.#keysAtom.reportObserved();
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
        let moved = false;
        for (const [key, value] of next) {
          this.set(key, value);
          moved ||= order.next().value !== key;
          if (moved) {
            const stored = super.get(key)!;
            super.delete(key);
            super.set(key, stored);
          }
        }
        if (moved) {
          this.#all.reportChanged();
          this.#keysAtom.reportChanged();
        }
      });
    return this;
  }
}

export class ObservableSet<T> extends Set<T> {
  #atom = new Atom();
  #options?: CreateObservableOptions;

  constructor(initial?: Iterable<T>, options?: CreateObservableOptions) {
    super();
    this.#options = options;

    administration(this).root = this.#atom;
    if (initial) this.replace(initial);
  }
  override values(): ReturnType<Set<T>['values']> {
    this.#atom.reportObserved();
    return super.values();
  }
  override keys(): ReturnType<Set<T>['keys']> {
    return this.values();
  }
  override entries(): ReturnType<Set<T>['entries']> {
    this.#atom.reportObserved();
    return super.entries();
  }
  override [Symbol.iterator](): ReturnType<Set<T>[typeof Symbol.iterator]> {
    return this.values();
  }
  override forEach(fn: (value: T, key: T, set: Set<T>) => void, context?: unknown) {
    this.#atom.reportObserved();
    super.forEach(fn, context);
  }

  override get size() {
    this.#atom.reportObserved();
    return super.size;
  }
  override has(value: T) {
    // A run of membership checks depends on this set only once. Starting or
    // leaving a tracker, detaching and writing all invalidate this shortcut.
    if (state[GraphKey.Active] && state[GraphKey.LastRead] !== this) {
      this.#atom.reportObserved();
      state[GraphKey.LastRead] = this;
    }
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

const readers = new Set(['map', 'filter', 'find', 'forEach', 'reduce']);

export function array<T = any>(
  initial: readonly T[] = [],
  options?: CreateObservableOptions,
): IObservableArray<T> {
  const data: any[] = initial.map((v) => enhance(v, options));
  const atom = new Atom();
  const wrappers: Record<string, Function> = {};
  let plain = true;
  const result = trackKeys(data, atom, {
    // Custom index getters must receive the proxy as their receiver.
    defineProperty(target, key, descriptor) {
      plain = false;
      return Reflect.defineProperty(target, key, descriptor);
    },
    get(target, key, receiver) {
      if (key === 'clear') return () => result.splice(0);
      if (key === 'replace') return (values: T[]) => result.splice(0, data.length, ...values);
      if (key === 'remove')
        return (value: T) => {
          const index = target.indexOf(value);
          return index >= 0 && !!result.splice(index, 1);
        };
      const value = Reflect.get(target, key, receiver);
      // Report one read for the collection. Element callbacks see the proxy.
      // Borrowed and replaced methods retain their original receiver semantics.
      if (plain && readers.has(key as string) && value === (Array.prototype as any)[key])
        return (wrappers[key as string] ??=
          key === 'reduce'
            ? function (this: T[], callback: Function, initial?: unknown) {
                if (
                  !plain ||
                  this !== result ||
                  typeof callback !== 'function' ||
                  target[key] !== value
                )
                  return Reflect.apply(value, this, arguments);
                atom.reportObserved();
                const fold = (acc: any, item: T, i: number) => callback(acc, item, i, result);
                return arguments.length > 1
                  ? target.reduce(fold, initial)
                  : target.reduce(fold);
              }
            : function (this: T[], callback: Function, context?: unknown) {
                if (
                  !plain ||
                  this !== result ||
                  typeof callback !== 'function' ||
                  (target as any)[key] !== value
                )
                  return Reflect.apply(value, this, arguments);
                atom.reportObserved();
                const call =
                  context === undefined
                    ? callback
                    : Function.prototype.bind.call(callback, context);
                return (target as any)[key]((item: T, i: number) => call(item, i, result));
              });
      if (mutators.has(key as string))
        return (...args: any[]) => runInAction(() => value.apply(receiver, args));
      if (key !== fieldsKey) atom.reportObserved();
      return value;
    },
    set(target, key, value) {
      if (Object.hasOwn(target, key) && Object.is((target as any)[key], value)) return true;
      if (!Reflect.set(target, key, enhance(value, options))) return false;
      atom.reportChanged();
      return true;
    },
  }) as IObservableArray<T>;

  return result;
}
