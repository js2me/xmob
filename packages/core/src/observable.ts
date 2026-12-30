import { Atom, AtomKind, atomKind, isAtom, type IEqualsComparer, equals } from './graph.js';
import { AtomKey, DEV, isFunction, state } from './shared.js';
import { isArray, compareStructural } from './compare.js';
import { fieldsKey, administration, isObservable } from './metadata.js';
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
  shallow?: boolean;
}

// The second argument of observable() is a set of annotations for a record,
// but an options object for collections. Nested values receive no annotations.
function convert(value: any, collections?: Options, options?: Options, annotations?: any) {
  if (isObservable(value)) return value;
  if (isArray(value)) return array(value, collections);
  if (value instanceof Set) return new ObservableSet(value, collections);
  if (value instanceof Map) return new ObservableMap(value, collections);
  const proto = Object.getPrototypeOf(value);
  return proto && proto !== Object.prototype ? value : object(value, annotations, options);
}

// Only prototype methods share a wrapper. Assigning a plain callback creates
// a fresh action or flow, while assigning a wrapper preserves its identity.
export function inferMethod(fn: (...args: any[]) => any, cache = true) {
  const previous = wrappers.get(fn);
  if (previous) {
    if (!isFunction(previous)) return fn;
    if (cache) return previous;
  }
  const next =
    fn.constructor?.name !== 'GeneratorFunction' ? wrapAction(fn, true) : wrapFlow(fn);
  if (cache) wrappers.set(fn, next);
  return next;
}

export const enhance = <T>(value: T, options?: Options): T => {
  if (!value || options?.deep === false) return value;
  if (typeof value === 'object') {
    const child = options?.shallow ? { deep: false } : undefined;
    return convert(value, child, child);
  }
  if (isFunction(value)) return inferMethod(value as (...args: any[]) => any, false) as T;
  return value;
};

// Reuse the same accessors across instances without retaining arbitrary keys.
const descriptors = /* @__PURE__ */ new Map<PropertyKey, PropertyDescriptor>();

export const accessors = (key: PropertyKey) => ({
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
  // Records already pass through a proxy. Bind directly to their field so
  // reads avoid a second proxy lookup. Classes share accessors by key.
  let descriptor = fields.proxy ? atom : descriptors.get(key);
  if (!descriptor) {
    if (descriptors.size === 256) descriptors.clear();
    descriptors.set(key, (descriptor = accessors(key)));
  }
  Object.defineProperty(target, key, {
    get: descriptor.get,
    set: descriptor.set,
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
  return typeof value === 'object' && value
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

export class Box<T> extends Atom implements IObservableValue<T> {
  override readonly [atomKind] = AtomKind.Box;
  declare get: () => T;
  declare set: (value: T) => void;

  constructor(value: T, wrap?: typeof enhance, options?: Options) {
    super();
    value = wrap ? wrap(value, options) : value;
    if (DEV) state.devtools?.callback?.(this, value);
    this.get = () => {
      this[AtomKey.Read]();
      return value;
    };
    this.set = (next) => {
      // Compare the original input so rejected writes skip deep conversion.
      if (!equals(value, next, options?.equals)) {
        value = wrap ? wrap(next, options) : next;
        if (DEV) state.devtools?.callback?.(this, value);
        this.reportChanged();
      }
    };
  }
}

export function box<T>(value: T, options?: CreateObservableOptions): IObservableValue<T>;
export function box<T>(
  value?: T,
  options?: CreateObservableOptions,
): IObservableValue<T | undefined>;
export function box<T>(value?: T, options?: CreateObservableOptions) {
  return new Box(value, enhance, options);
}
