import {
  Atom,
  AtomKind,
  atomKind,
  isAtom,
  type IEqualsComparer,
  equals,
  state,
} from './graph.js';
import { AtomKey, GraphKey } from './shared.js';
import { compareStructural } from './compare.js';
import { fieldsKey, administration, isObservable } from './metadata.js';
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

// The second argument of observable() is a set of annotations for a record,
// but an options object for collections. Nested values receive no annotations.
function convert(value: any, collections?: Options, options?: Options, annotations?: any) {
  if (isObservable(value)) return value;
  if (Array.isArray(value)) return array(value, collections);
  if (value instanceof Set) return new ObservableSet(value, collections);
  if (value instanceof Map) return new ObservableMap(value, collections);
  const proto = Object.getPrototypeOf(value);
  return proto && proto !== Object.prototype ? value : object(value, annotations, options);
}

export function enhance<T>(value: T, options?: Options): T {
  if (options?.deep === false) return value;
  const child = options?.shallow ? { deep: false } : undefined;
  return typeof value === 'object' && value ? convert(value, child, child) : value;
}

// Reuse the same accessors across instances without retaining arbitrary keys.
const descriptors = /* @__PURE__ */ new Map<PropertyKey, PropertyDescriptor>();

function accessors(key: PropertyKey) {
  return {
    get(this: any) {
      return this[fieldsKey].get(key).get();
    },
    set(this: any, v: any) {
      this[fieldsKey].get(key).set(v);
    },
    enumerable: false,
    configurable: true,
  };
}
export function install(
  target: object,
  key: PropertyKey,
  atom: Box<any> | ({ get(): any; set(value: any): void } & Atom),
  enumerable?: boolean,
  fields = administration(target),
) {
  fields.set(key, atom);
  // A record already goes through a proxy. Its bound accessors avoid a
  // second proxy read for the metadata. Classes share descriptors by key.
  let descriptor: PropertyDescriptor | undefined = fields.root
    ? { get: atom.get, set: atom.set, configurable: true }
    : descriptors.get(key);
  if (!descriptor) {
    if (descriptors.size >= 256) descriptors.clear();
    descriptors.set(key, (descriptor = accessors(key)));
  }
  descriptor.enumerable = enumerable;
  Object.defineProperty(target, key, descriptor);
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
  isObservable(value) && Array.isArray(value);
export const isObservableMap = (value: unknown): value is ObservableMap<any, any> =>
  isObservable(value) && value instanceof Map;
export const isObservableSet = (value: unknown): value is ObservableSet<any> =>
  isObservable(value) && value instanceof Set;
export const isObservableObject = (value: unknown): value is object =>
  isObservable(value) &&
  !(isAtom(value) || value instanceof Map || value instanceof Set || Array.isArray(value));

export class Box<T> extends Atom implements IObservableValue<T> {
  override readonly [atomKind] = AtomKind.Box;
  declare get: () => T;
  declare set: (value: T) => void;

  constructor(value: T, wrap?: typeof enhance, options?: Options) {
    super();
    if (wrap) value = wrap(value, options);
    this.get = () => {
      const reader = state[GraphKey.Active];
      if (reader && !reader.disposed && state[GraphKey.LastRead] !== this) {
        state[GraphKey.LastRead] = this;
        if (this[AtomKey.Live] && !reader.capture) reader.sources.set(this, -1 - this.version);
        else this.reportObserved();
      }
      return value;
    };
    this.set = (next) => {
      if (!equals(value, next, options?.equals)) {
        value = wrap ? wrap(next, options) : next;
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
