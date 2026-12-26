import { Atom, transaction, untracked } from './graph.js';
import { action, actionBound, wrapAction } from './action.js';
import { flow, flowBound } from './flow.js';
import { Derived } from './computed.js';
import { $mobx, administration } from './metadata.js';
import { Box, enhance, install, type CreateObservableOptions } from './observable.js';

export type AnnotationMapEntry = boolean | Function;
export type AnnotationsMap<T, AdditionalKeys extends PropertyKey = never> = {
  [Key in Exclude<keyof T, 'toString'>]?: AnnotationMapEntry;
} & Partial<Record<AdditionalKeys, AnnotationMapEntry>>;

function annotate(
  target: any,
  key: PropertyKey,
  descriptor: PropertyDescriptor,
  annotation: any = true,
  options?: CreateObservableOptions,
) {
  if (annotation === false) return;
  const { value, get, set, enumerable } = descriptor;
  if (get) {
    install(
      target,
      key,
      new Derived(get.bind(target), { ...annotation.options, set: set?.bind(target) }),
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
      annotation === flow ||
      annotation === flowBound ||
      (annotation === true && value.constructor.name === 'GeneratorFunction');
    const method =
      annotation === actionBound || annotation === flowBound || options?.autoBind
        ? value.bind(target)
        : value;
    Object.defineProperty(target, key, {
      value: generator ? flow(method) : wrapAction(method, annotation === true),
      writable: true,
      configurable: true,
    });
  } else {
    install(target, key, new Box(value, enhance, annotation.config ?? options), enumerable);
  }
}

function apply(
  target: any,
  source: any,
  annotations: any,
  options: CreateObservableOptions | undefined,
  auto: boolean,
) {
  const fields = administration(target);
  if (!fields.has($mobx)) fields.set($mobx, new Atom());
  const seen = new Set<PropertyKey>();
  for (
    let obj = source;
    obj && obj !== Object.prototype && obj !== Function.prototype;
    obj = Object.getPrototypeOf(obj)
  ) {
    for (const key of Reflect.ownKeys(obj)) {
      if (seen.has(key) || (key === 'constructor' && obj !== source)) continue;
      seen.add(key);
      const specified = annotations && Object.hasOwn(annotations, key);
      if (!auto && !specified) continue;
      const descriptor = Object.getOwnPropertyDescriptor(obj, key)!;
      const annotation = specified ? annotations[key] : undefined;
      if (target !== source && annotation === false)
        Object.defineProperty(target, key, descriptor);
      else annotate(target, key, descriptor, annotation, options);
    }
    if (target !== source) break;
  }
  return target;
}

export function makeObservable<T extends object, K extends PropertyKey = never>(
  target: T,
  annotations: AnnotationsMap<T, NoInfer<K>> = {},
  options?: CreateObservableOptions,
): T {
  return untracked(() => apply(target, target, annotations, options, false));
}

export function makeAutoObservable<T extends object, K extends PropertyKey = never>(
  target: T,
  overrides?: AnnotationsMap<T, NoInfer<K>>,
  options?: CreateObservableOptions,
): T {
  return untracked(() => apply(target, target, overrides, options, true));
}

export function extendObservable<T extends object, P extends object>(
  target: T,
  props: P,
  annotations?: AnnotationsMap<P>,
  options?: CreateObservableOptions,
): T & P {
  return untracked(() => {
    const fields = administration(target);
    if (Reflect.ownKeys(props).some((key) => fields.has(key)))
      throw new Error('Already observable');
    apply(target, props, annotations, options, true);
    fields.get($mobx)?.reportChanged();
    return target as T & P;
  });
}

export function object<T extends object>(
  props: T,
  annotations?: AnnotationsMap<T>,
  options?: CreateObservableOptions,
): T {
  const proxy = createRecord(Object.getPrototypeOf(props), enhance, options);
  return untracked(() => apply(proxy, props, annotations, options, true));
}

// A shallow model can reuse key tracking without including deep collection conversion.
export function createRecord(
  prototype: object | null,
  convert: typeof enhance,
  options?: CreateObservableOptions,
) {
  const keys = new Atom();
  const proxy = new Proxy(Object.create(prototype), {
    get(target, key, receiver) {
      if (!(key in target)) keys.reportObserved();
      return Reflect.get(target, key, receiver);
    },
    has(target, key) {
      keys.reportObserved();
      return key in target;
    },
    ownKeys(target) {
      keys.reportObserved();
      return Reflect.ownKeys(target);
    },
    set(target, key, value, receiver) {
      if (Object.hasOwn(target, key)) return Reflect.set(target, key, value, receiver);
      install(receiver, key, new Box(value, convert, options), true);
      keys.reportChanged();
      return true;
    },
    deleteProperty(target, key) {
      if (!Object.hasOwn(target, key)) return true;
      if (!Reflect.deleteProperty(target, key)) return false;
      const fields = administration(proxy);
      const old = fields.get(key);
      fields.delete(key);
      transaction(() => {
        old?.reportChanged();
        keys.reportChanged();
      });
      return true;
    },
  });
  administration(proxy).set($mobx, keys);
  return proxy;
}
