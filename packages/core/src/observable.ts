import { Atom, atomKind, isAtom, type IEqualsComparer, untracked } from './graph.js';
import { compareStructural } from './compare.js';
import { administration, isObservable } from './metadata.js';
import {
  array,
  type IObservableArray,
  ObservableMap,
  ObservableSet,
  type IObservableMapInitialValues,
} from './collections.js';
import { object, type AnnotationsMap } from './objects.js';

export interface CreateObservableOptions {
  name?: string;
  deep?: boolean;
  equals?: IEqualsComparer<any>;
  autoBind?: boolean;
}

export interface IObservableValue<T> {
  get(): T;
  set(value: T): void;
}

interface Options extends CreateObservableOptions {
  shallow?: boolean;
}

function plain(value: object) {
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function enhance<T>(value: T, options?: Options): T {
  if (options?.deep === false || !value || typeof value !== 'object' || isObservable(value))
    return value;
  const child = options?.shallow ? { deep: false } : undefined;
  if (Array.isArray(value)) return array(value, child) as T;
  if (value instanceof Map) return new ObservableMap(value, child) as T;
  if (value instanceof Set) return new ObservableSet(value, child) as T;
  return plain(value) ? object(value, undefined, child) : value;
}

export class Box<T> extends Atom implements IObservableValue<T> {
  override readonly [atomKind] = 'box';
  private value: T;

  constructor(
    value: T,
    private convert: typeof enhance,
    private options?: Options,
  ) {
    super();
    this.value = convert(value, options);
  }

  get() {
    this.reportObserved();
    return this.value;
  }

  set(next: T) {
    if (untracked(() => (this.options?.equals ?? Object.is)(this.value, next))) return;
    this.value = this.convert(next, this.options);
    this.reportChanged();
  }
}

function box<T>(value: T, options?: CreateObservableOptions): IObservableValue<T>;
function box<T>(value?: T, options?: CreateObservableOptions): IObservableValue<T | undefined>;
function box<T>(value?: T, options?: CreateObservableOptions) {
  return new Box(value, enhance, options);
}

export function install(
  target: object,
  key: PropertyKey,
  atom: Box<any> | ({ get(): any; set(value: any): void } & Atom),
  enumerable?: boolean,
) {
  administration(target).set(key, atom);
  Object.defineProperty(target, key, {
    get: atom.get.bind(atom),
    set: atom.set.bind(atom),
    enumerable,
    configurable: true,
  });
}

type Field = ClassAccessorDecoratorContext<any> | ClassFieldDecoratorContext<any>;
function annotation(config: Options) {
  function decorate(
    _target: ClassAccessorDecoratorTarget<any, any> | undefined,
    context: Field,
  ): any {
    const key = context.name;
    if (context.kind === 'field') {
      context.addInitializer(function (this: any) {
        install(this, key, new Box(this[key], enhance, config), true);
      });
      return;
    }
    return {
      init(this: object, initial: any) {
        administration(this).set(key, new Box(initial, enhance, config));
      },
      get(this: object) {
        return (administration(this).get(key) as Box<any>).get();
      },
      set(this: object, value: any) {
        (administration(this).get(key) as Box<any>).set(value);
      },
    };
  }
  return Object.assign(decorate, { config });
}

export const observableRef = /* @__PURE__ */ annotation({ deep: false });
export const observableDeep = /* @__PURE__ */ annotation({ deep: true });
export const observableShallow = /* @__PURE__ */ annotation({ shallow: true });
export const observableStruct = /* @__PURE__ */ annotation({
  deep: false,
  equals: compareStructural,
});

function createObservable(
  value: ClassAccessorDecoratorTarget<any, any> | undefined,
  context: Field,
): any;
function createObservable<T>(
  value: T[],
  options?: CreateObservableOptions,
): IObservableArray<T>;
function createObservable<K, V>(
  value: Map<K, V>,
  options?: CreateObservableOptions,
): ObservableMap<K, V>;
function createObservable<T>(
  value: Set<T>,
  options?: CreateObservableOptions,
): ObservableSet<T>;
function createObservable<T extends object>(
  value: T,
  annotations?: AnnotationsMap<T>,
  options?: CreateObservableOptions,
): T;
function createObservable<T>(value: T, options?: CreateObservableOptions): IObservableValue<T>;
function createObservable(value: any, args?: any, options?: CreateObservableOptions): any {
  if (args?.kind === 'accessor' || args?.kind === 'field') return observableDeep(value, args);
  if (isObservable(value)) return value;
  if (Array.isArray(value)) return array(value, args);
  if (value instanceof Map) return new ObservableMap(value, args);
  if (value instanceof Set) return new ObservableSet(value, args);
  if (value && typeof value === 'object')
    return plain(value) ? object(value, args, options) : value;
  return box(value, args);
}

export const observable = /* @__PURE__ */ Object.assign(createObservable, {
  box,
  array,
  object,
  map: <K = any, V = any>(
    initial?: IObservableMapInitialValues<K, V>,
    options?: CreateObservableOptions,
  ) => new ObservableMap<K, V>(initial, options),
  set: <T = any>(initial?: Iterable<T>, options?: CreateObservableOptions) =>
    new ObservableSet<T>(initial, options),
  ref: observableRef,
  deep: observableDeep,
  shallow: observableShallow,
  struct: observableStruct,
});

export const isBoxedObservable = (value: unknown): value is IObservableValue<any> =>
  isAtom(value) && value[atomKind] === 'box';
export const isObservableArray = (value: unknown): value is IObservableArray<any> =>
  Array.isArray(value) && isObservable(value);
export const isObservableMap = (value: unknown): value is ObservableMap<any, any> =>
  value instanceof Map && isObservable(value);
export const isObservableSet = (value: unknown): value is ObservableSet<any> =>
  value instanceof Set && isObservable(value);
export const isObservableObject = (value: unknown): value is object =>
  isObservable(value) &&
  !(isAtom(value) || value instanceof Map || value instanceof Set || Array.isArray(value));
