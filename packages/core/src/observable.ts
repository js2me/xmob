import { Atom, AtomKind, atomKind, isAtom, type IEqualsComparer, equals } from './graph.js';
import { AtomKey, DEV, isFunction, state, defineProperty, getPrototypeOf } from './shared.js';
import { isArray, compareStructural } from './compare.js';
import { FieldKey, fieldsKey, administration, isObservable } from './metadata.js';
import {
  array,
  type IObservableArray,
  ObservableMap,
  ObservableSet,
  type IObservableMapInitialValues,
} from './collections.js';
import { wrapAction, wrappers } from './action.js';
import { wrapFlow } from './flow.js';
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
  shallow?: true;
}

// Record arguments are annotations; collection arguments are options. Nested values have no
// annotations.
function convert(value: any, collections?: Options, options?: Options, annotations?: any) {
  if (isObservable(value)) return value;
  if (isArray(value)) return array(value, collections);
  if (value instanceof Set) return new ObservableSet(value, collections);
  if (value instanceof Map) return new ObservableMap(value, collections);
  const proto = getPrototypeOf(value);
  return proto && proto !== Object.prototype ? value : object(value, annotations, options);
}

// Cache wrappers only for prototype methods; preserve already wrapped callbacks.
export function inferMethod(fn: (...args: any[]) => any, own?: boolean) {
  const previous = wrappers.get(fn);
  if (previous) {
    if (!isFunction(previous)) return fn;
    if (!own) return previous;
  }
  const next =
    fn.constructor?.name !== 'GeneratorFunction' ? wrapAction(fn, true) : wrapFlow(fn);
  if (!own) wrappers.set(fn, next);
  return next;
}

export const enhance = <T>(value: T, options?: Options): T => {
  if (options?.deep === false) return value;
  if (value && typeof value === 'object') {
    options = options?.shallow && { deep: false };
    return convert(value, options, options);
  }
  if (isFunction(value)) return inferMethod(value as (...args: any[]) => any, true) as T;
  return value;
};

// Share accessors by field name while keeping the cache bounded.
const descriptors = /* @__PURE__ */ new Map<PropertyKey, PropertyDescriptor>();

export const accessors = (key: PropertyKey) => ({
  configurable: true,
  get(this: any) {
    return this[fieldsKey].get(key).get();
  },
  set(this: any, v: any) {
    this[fieldsKey].get(key).set(v);
  },
});

export function install(
  target: object,
  key: PropertyKey,
  atom: Box<any> | ({ get(): any; set(value: any): void } & Atom),
  enumerable?: boolean,
  fields = administration(target),
) {
  fields.set(key, atom);
  let descriptor = descriptors.get(key);
  if (!descriptor) {
    if (descriptors.size > 255) descriptors.clear();
    descriptors.set(key, (descriptor = accessors(key)));
  }
  // defineProperty consumes the flags synchronously. Keep the public proxy
  // as receiver for accessors defined outside the library.
  descriptor.enumerable = enumerable;
  defineProperty(
    fields[FieldKey.View] === target ? fields[FieldKey.Target]! : target,
    key,
    descriptor,
  );
}

type Field = ClassAccessorDecoratorContext<any> | ClassFieldDecoratorContext<any>;
function annotation(config: Options) {
  function decorate(
    _target: ClassAccessorDecoratorTarget<any, any> | undefined,
    context: Field,
  ): any {
    const key = context.name;
    if (!_target)
      return void context.addInitializer(function (this: any) {
        install(this, key, box(this[key], config) as Box<any>, true);
      });
    return {
      init(this: object, initial: any) {
        administration(this).set(key, box(initial, config) as Box<any>);
      },
      ...accessors(key),
    };
  }
  decorate.config = config;
  return decorate;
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
  if (typeof args?.kind === 'string') return observableDeep(value, args);
  return value && typeof value === 'object'
    ? convert(value, args, options, args)
    : box(value, args);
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
  isAtom(value) && value[atomKind] === AtomKind.Box;
export const isObservableArray = (value: unknown): value is IObservableArray<any> =>
  isObservable(value) && isArray(value);
export const isObservableMap = (value: unknown): value is ObservableMap<any, any> =>
  isObservable(value) && value instanceof Map;
export const isObservableSet = (value: unknown): value is ObservableSet<any> =>
  isObservable(value) && value instanceof Set;
export const isObservableObject = (value: unknown): value is object =>
  isObservable(value) &&
  !(isAtom(value) || value instanceof Map || value instanceof Set || isArray(value));

export type Box<T> = Atom & IObservableValue<T>;

export function createBox<T>(value: T, wrap?: typeof enhance, options?: Options): Box<T> {
  const atom = new Atom(AtomKind.Box) as Box<T>;
  value = wrap ? wrap(value, options) : value;
  if (DEV ? process.env.NODE_ENV !== 'production' : false) {
    state.devtools?.callback?.(atom, value);
    state.devtools?.box?.(atom, () => value);
  }
  atom.get = () => {
    atom[AtomKey.Read]();
    return value;
  };
  atom.set = (next) => {
    if (!equals(value, next, options?.equals)) {
      if (DEV ? process.env.NODE_ENV !== 'production' : false)
        state.devtools?.changing?.(atom, value);
      value = wrap ? wrap(next, options) : next;
      if (DEV ? process.env.NODE_ENV !== 'production' : false)
        state.devtools?.callback?.(atom, value);
      atom.reportChanged();
    }
  };
  return atom;
}

export function box<T>(value: T, options?: CreateObservableOptions): IObservableValue<T>;
export function box<T>(
  value?: T,
  options?: CreateObservableOptions,
): IObservableValue<T | undefined>;
export function box<T>(value?: T, options?: CreateObservableOptions) {
  return createBox(value, enhance, options);
}
