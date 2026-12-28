import { DEV, fail, GraphKey, state } from './shared.js';
import { Derived } from './computed.js';
import { action, actionBound, wrapAction } from './action.js';
import { flow, flowBound } from './flow.js';
import { Atom, type KeyedAtom, runInAction, transaction, untracked } from './graph.js';
import { fieldsKey, getAtom, administration, changeKey, trackKeys } from './metadata.js';
import { box, Box, enhance, install, type CreateObservableOptions } from './observable.js';

export type AnnotationMapEntry = boolean | Function;
export type AnnotationsMap<T, AdditionalKeys extends PropertyKey = never> = {
  [Key in Exclude<keyof T, 'toString'>]?: AnnotationMapEntry;
} & Partial<Record<AdditionalKeys, AnnotationMapEntry>>;

export function extendObservable<T extends object, P extends object>(
  target: T,
  props: P,
  annotations?: AnnotationsMap<P>,
  options?: CreateObservableOptions,
): T & P {
  return runInAction(() => {
    const fields = administration(target);
    const keys = Reflect.ownKeys(props);
    for (const key of keys) {
      if (fields.has(key)) fail(6);
    }
    apply(target, props, annotations, options);
    const index = getAtom(target) as Atom;
    for (const key of keys) changeKey(index, key);
    return target as T & P;
  });
}

// Share an unbound auto action only while its original method is reachable.
// Inspect the prototype on every call so changes and overrides still take effect.
const methods = /* @__PURE__ */ new WeakMap<Function, PropertyDescriptor>();

function apply(
  target: any,
  source: any,
  annotations: any,
  options: CreateObservableOptions | undefined,
  auto = true,
) {
  return untracked(() => {
    const own: PropertyKey[] = Object.getOwnPropertyNames(source);
    for (const key of Object.getOwnPropertySymbols(source)) own.push(key);
    const fields = administration(target);
    for (
      let obj = source;
      obj && obj !== Object.prototype && obj !== Function.prototype;
      obj = target === source && Object.getPrototypeOf(obj)
    ) {
      for (const key of obj === source ? own : Reflect.ownKeys(obj)) {
        if (
          key === fieldsKey ||
          (obj !== source && (key === 'constructor' || Object.hasOwn(target, key)))
        )
          continue;
        const desc = Object.getOwnPropertyDescriptor(obj, key)!;
        const ann =
          annotations && Object.hasOwn(annotations, key) ? (annotations[key] ?? true) : auto;
        if (!ann) {
          if (target !== source) Object.defineProperty(target, key, desc);
          continue;
        }
        const { value, get, set, enumerable } = desc;
        if (get) {
          install(
            target,
            key,
            new Derived(get.bind(target), { ...ann.options, set: set?.bind(target) }),
            false,
            fields,
          );
        } else if (
          typeof value === 'function' &&
          (ann === true ||
            ann === action ||
            ann === flow ||
            ann === actionBound ||
            ann === flowBound)
        ) {
          const bind = options?.autoBind || ann === actionBound || ann === flowBound;
          const shared = ann === true && obj !== source && !bind;
          let descriptor = shared && methods.get(value);
          if (!descriptor) {
            const method = bind ? value.bind(target) : value;
            const generator =
              ann === true
                ? value.constructor.name === 'GeneratorFunction'
                : ann === flow || ann === flowBound;
            descriptor = {
              value: generator ? flow(method) : wrapAction(method, ann === true),
              writable: true,
              configurable: true,
            };
            if (shared) methods.set(value, descriptor);
          }
          Object.defineProperty(target, key, descriptor);
        } else
          install(
            target,
            key,
            box(value, ann.config ?? options) as Box<any>,
            enumerable,
            fields,
          );
      }
    }
    // Ignore nested deep conversions and stores owned by a DI scope.
    if (DEV && !state[GraphKey.Context] && (target === source || options?.name))
      state.devtools?.store(target, options?.name);
    return target;
  });
}

export function makeObservable<T extends object, K extends PropertyKey = never>(
  target: T,
  annotations?: AnnotationsMap<T, NoInfer<K>>,
  options?: CreateObservableOptions,
): T {
  return apply(target, target, annotations, options, false);
}

export function makeAutoObservable<T extends object, K extends PropertyKey = never>(
  target: T,
  overrides?: AnnotationsMap<T, NoInfer<K>>,
  options?: CreateObservableOptions,
): T {
  return apply(target, target, overrides, options);
}

export function object<T extends object>(
  props: T,
  annotations?: AnnotationsMap<T>,
  options?: CreateObservableOptions,
): T {
  return apply(
    createRecord(Object.getPrototypeOf(props), enhance, options),
    props,
    annotations,
    options,
  );
}

// A shallow model can reuse key tracking without including deep collection conversion.
export function createRecord(
  prototype: object | null,
  convert?: typeof enhance,
  options?: CreateObservableOptions,
) {
  const keys: KeyedAtom = new Atom();
  const proxy: any = trackKeys(Object.create(prototype), keys, {
    get(target, key) {
      if (!(key in target)) keys.reportObserved(administration(keys), key);
      return Reflect.get(target, key, proxy);
    },
    set(target, key, value) {
      if (Object.hasOwn(target, key)) return Reflect.set(target, key, value, proxy);
      install(proxy, key, new Box(value, convert, options), true);
      transaction(() => changeKey(keys, key));
      return true;
    },
  });

  return proxy;
}
