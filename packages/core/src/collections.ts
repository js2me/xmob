import { Atom, _getGlobalState, runInAction, transaction } from './graph.js';
import { $mobx, administration } from './metadata.js';
import { enhance, type CreateObservableOptions } from './observable.js';

export type IObservableMapInitialValues<K, V> = Iterable<readonly [K, V]> | Record<string, V>;
export type IObservableSetInitialValues<T> = Iterable<T>;

function entries<K, V>(input: IObservableMapInitialValues<K, V>): Iterable<readonly [K, V]> {
  return Symbol.iterator in input
    ? (input as Iterable<readonly [K, V]>)
    : (Object.entries(input) as [K, V][]);
}

// Derive iterator signatures from the consumer’s lib, including TypeScript 5.5.
export class ObservableMap<K, V> extends Map<K, V> {
  private all = new Atom();
  private keysAtom = new Atom();
  private fields = administration(this);
  private presence = new Map<K, Atom>();

  constructor(
    initial?: IObservableMapInitialValues<K, V>,
    private options?: CreateObservableOptions,
  ) {
    super();
    this.fields.set($mobx, this.all);
    if (initial) this.merge(initial);
  }

  private observe(key: K, fields = this.fields) {
    const observer = _getGlobalState().active;
    if (!observer) return;
    // A discarded render must not allocate persistent entries for missing keys.
    if (observer.capture) {
      const version = this.all.version;
      observer.capture.push(() => {
        this.observe(key, fields);
        return this.all.version !== version;
      });
      return;
    }
    let atom = fields.get(key);
    if (!atom) {
      atom = new Atom();
      atom.release = () => fields.delete(key);
      fields.set(key, atom);
    }
    atom.reportObserved();
  }

  override get(key: K) {
    this.observe(key);
    return super.get(key);
  }

  override has(key: K) {
    this.observe(key, this.presence);
    return super.has(key);
  }

  override get size() {
    this.keysAtom.reportObserved();
    return super.size;
  }

  private changed(key: K, keys: boolean) {
    transaction(() => {
      this.fields.get(key)?.reportChanged();
      if (keys) {
        this.presence.get(key)?.reportChanged();
        this.keysAtom.reportChanged();
      }
      this.all.reportChanged();
    });
  }

  override set(key: K, value: V) {
    const added = !super.has(key);
    if (added || !Object.is(super.get(key), value)) {
      super.set(key, enhance(value, this.options));
      this.changed(key, added);
    }
    return this;
  }

  override delete(key: K) {
    const deleted = super.delete(key);
    if (deleted) this.changed(key, true);
    return deleted;
  }

  override clear() {
    runInAction(() => {
      for (const key of super.keys()) this.delete(key);
    });
  }

  override keys(): ReturnType<Map<K, V>['keys']> {
    this.keysAtom.reportObserved();
    return super.keys();
  }
  override entries(): ReturnType<Map<K, V>['entries']> {
    this.all.reportObserved();
    return super.entries();
  }
  override values(): ReturnType<Map<K, V>['values']> {
    this.all.reportObserved();
    return super.values();
  }
  override [Symbol.iterator](): ReturnType<Map<K, V>[typeof Symbol.iterator]> {
    return this.entries();
  }
  override forEach(fn: (value: V, key: K, map: Map<K, V>) => void, context?: unknown) {
    this.all.reportObserved();
    super.forEach(fn, context);
  }

  merge(input: IObservableMapInitialValues<K, V>) {
    runInAction(() => {
      for (const [key, value] of entries(input)) this.set(key, value);
    });
    return this;
  }

  replace(input: IObservableMapInitialValues<K, V>) {
    if (input !== this)
      runInAction(() => {
        this.clear();
        this.merge(input);
      });
    return this;
  }
}

export class ObservableSet<T> extends Set<T> {
  private atom = new Atom();
  constructor(
    initial?: Iterable<T>,
    private options?: CreateObservableOptions,
  ) {
    super();
    administration(this).set($mobx, this.atom);
    if (initial) this.replace(initial);
  }

  override get size() {
    this.atom.reportObserved();
    return super.size;
  }
  override has(value: T) {
    this.atom.reportObserved();
    return super.has(value);
  }
  override values(): ReturnType<Set<T>['values']> {
    this.atom.reportObserved();
    return super.values();
  }
  override keys(): ReturnType<Set<T>['keys']> {
    return this.values();
  }
  override entries(): ReturnType<Set<T>['entries']> {
    this.atom.reportObserved();
    return super.entries();
  }
  override [Symbol.iterator](): ReturnType<Set<T>[typeof Symbol.iterator]> {
    return this.values();
  }
  override forEach(fn: (value: T, key: T, set: Set<T>) => void, context?: unknown) {
    this.atom.reportObserved();
    super.forEach(fn, context);
  }

  override add(value: T) {
    if (!super.has(value)) {
      super.add(enhance(value, this.options));
      this.atom.reportChanged();
    }
    return this;
  }

  override delete(value: T) {
    const deleted = super.delete(value);
    if (deleted) this.atom.reportChanged();
    return deleted;
  }

  override clear() {
    if (super.size) {
      super.clear();
      this.atom.reportChanged();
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

const mutators = [
  'copyWithin',
  'fill',
  'pop',
  'push',
  'reverse',
  'shift',
  'sort',
  'splice',
  'unshift',
];

export function array<T = any>(
  initial: readonly T[] = [],
  options?: CreateObservableOptions,
): IObservableArray<T> {
  const atom = new Atom();
  const data: any[] = initial.map((v) => enhance(v, options));
  const result = new Proxy(data, {
    get(target, key, receiver) {
      if (key === 'clear') return () => result.splice(0);
      if (key === 'replace') return (values: T[]) => result.splice(0, data.length, ...values);
      if (key === 'remove')
        return (value: T) => {
          const index = data.indexOf(value);
          return index !== -1 && !!result.splice(index, 1);
        };
      const value = Reflect.get(target, key, receiver);
      if (mutators.includes(key as string))
        return (...args: any[]) => runInAction(() => value.apply(receiver, args));
      atom.reportObserved();
      return value;
    },
    set(target, key, value) {
      if (!Object.hasOwn(target, key) || !Object.is(Reflect.get(target, key), value)) {
        if (!Reflect.set(target, key, enhance(value, options))) return false;
        atom.reportChanged();
      }
      return true;
    },
    deleteProperty(target, key) {
      if (Object.hasOwn(target, key) && Reflect.deleteProperty(target, key))
        atom.reportChanged();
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
  }) as IObservableArray<T>;
  administration(result).set($mobx, atom);
  return result;
}
