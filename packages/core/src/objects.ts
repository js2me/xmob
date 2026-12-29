import { isFunction, DEV, fail, GraphKey, state } from './shared.js';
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
    const keys = Reflect.ownKeys(props);
    const fields = administration(target);
    for (const key of keys) {
      if (fields.has(key)) fail(6);
    }
    apply(target, props, annotations, options);
    const index = getAtom(target) as Atom;
    for (const key of keys) changeKey(index, key);
    return target as T & P;
  });
}

function apply(
  target: any,
  source: any,
  annotations: any,
  options: CreateObservableOptions | undefined,
  auto = true,
) {
  return untracked(() => {
    const fields = administration(target);
    for (
      let obj = source;
      obj && obj !== Object.prototype && obj !== Function.prototype;
      obj = target === source && Object.getPrototypeOf(obj)
    ) {
      for (const key of Reflect.ownKeys(obj)) {
        if (
          obj === source
            ? key === fieldsKey
            : key === 'constructor' || Object.hasOwn(target, key)
        )
          continue;
        const desc = Object.getOwnPropertyDescriptor(obj, key)!;
        const ann =
          annotations && Object.hasOwn(annotations, key) ? (annotations[key] ?? true) : auto;
        if (!ann) {
          if (target !== source) Object.defineProperty(target, key, desc);
          continue;
        }
        let { value, get, set, enumerable } = desc;
        if (
          isFunction(value) &&
          (ann === true ||
            ann === action ||
            ann === actionBound ||
            ann === flow ||
            ann === flowBound)
        ) {
          if (ann === true ? options?.autoBind : ann === actionBound || ann === flowBound)
            value = value.bind(target);
          Object.defineProperty(target, key, {
            value: (
              ann === true
                ? value.constructor.name === 'GeneratorFunction'
                : ann === flow || ann === flowBound
            )
              ? flow(value)
              : wrapAction(value, ann === true),
            // Only inferred own callbacks are data that should survive a spread.
            enumerable: enumerable && obj === source && ann === true,
            writable: true,
            configurable: true,
          });
        } else
          install(
            target,
            key,
            get
              ? new Derived(get, { ...ann.options, set, context: target })
              : (box(value, ann.config ?? options) as Box<any>),
            !get && enumerable,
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
