import { fail } from './shared.js';
import { Derived } from './computed.js';
import { action, actionBound, wrapAction } from './action.js';
import { flow, flowBound } from './flow.js';
import { Atom, type KeyedAtom, runInAction, transaction, untracked } from './graph.js';
import { $mobx, administration, changeKey, trackKeys } from './metadata.js';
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
    const index = fields.get($mobx)!;
    for (const key of keys) changeKey(index, key);
    return target as T & P;
  });
}

function apply(
  target: any,
  source: any,
  annotations: any = {},
  options: CreateObservableOptions | undefined,
  auto = true,
) {
  return untracked(() => {
    const fields = administration(target);
    if (!fields.get($mobx)) fields.set($mobx, new Atom());
    for (
      let obj = source;
      obj && obj !== Object.prototype && obj !== Function.prototype;
      obj = target === source && Object.getPrototypeOf(obj)
    ) {
      for (const key of Reflect.ownKeys(obj)) {
        // Installing a member creates an own property. Keep the most derived
        // implementation when walking the rest of the prototype chain.
        if (obj !== source && (key === 'constructor' || Object.hasOwn(target, key))) continue;
        const annotation = Object.hasOwn(annotations, key) ? (annotations[key] ?? true) : auto;
        const descriptor = Reflect.getOwnPropertyDescriptor(obj, key)!;
        if (!annotation) {
          if (target !== source) Object.defineProperty(target, key, descriptor);
          continue;
        }
        const { value } = descriptor;
        if (descriptor.get) {
          install(
            target,
            key,
            new Derived(descriptor.get.bind(target), {
              ...annotation.options,
              set: descriptor.set?.bind(target),
            }),
            false,
          );
        } else if (
          typeof value === 'function' &&
          (annotation === true ||
            annotation === action ||
            annotation === actionBound ||
            annotation === flow ||
            annotation === flowBound)
        ) {
          const generator =
            annotation === true
              ? value.constructor.name === 'GeneratorFunction'
              : annotation === flow || annotation === flowBound;
          const method =
            options?.autoBind || annotation === actionBound || annotation === flowBound
              ? value.bind(target)
              : value;
          Object.defineProperty(target, key, {
            value: generator ? flow(method) : wrapAction(method, annotation === true),
            writable: true,
            configurable: true,
          });
        } else {
          install(
            target,
            key,
            box(value, annotation.config ?? options) as Box<any>,
            descriptor.enumerable,
          );
        }
      }
    }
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
  const proxy = trackKeys(Object.create(prototype), keys, {
    get(target, key, receiver) {
      if (!(key in target)) keys.reportObserved(administration(keys), key);
      return Reflect.get(target, key, receiver);
    },
    set(target, key, value, receiver) {
      if (Object.hasOwn(target, key)) return Reflect.set(target, key, value, receiver);
      install(receiver, key, new Box(value, convert, options), true);
      transaction(() => changeKey(keys, key));
      return true;
    },
  });

  return proxy;
}
