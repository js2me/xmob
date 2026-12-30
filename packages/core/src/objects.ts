import { AnnotationKey, isFunction, DEV, fail, GraphKey, state } from './shared.js';
import { wrapAction } from './action.js';
import { Derived } from './computed.js';
import { Atom, type KeyedAtom, runInAction, transaction, untracked } from './graph.js';
import {
  type Fields,
  fieldsKey,
  getAtom,
  administration,
  changeKey,
  trackKeys,
} from './metadata.js';
import {
  Box,
  enhance,
  inferMethod,
  install,
  type CreateObservableOptions,
} from './observable.js';

export type AnnotationMapEntry = boolean | Function;
export type AnnotationsMap<T, AdditionalKeys extends PropertyKey = never> = {
  [Key in Exclude<keyof T, 'toString'>]?: AnnotationMapEntry;
} & Partial<Record<AdditionalKeys, AnnotationMapEntry>>;

export const extendObservable = <T extends object, P extends object>(
  target: T,
  props: P,
  annotations?: AnnotationsMap<P>,
  options?: CreateObservableOptions,
): T & P => {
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
};

function apply(
  target: any,
  source: any,
  annotations: any,
  options: CreateObservableOptions | undefined,
  manual?: boolean,
) {
  return untracked(() => {
    // Enumerate the initial keys before adding metadata. Register the owner
    // before converting its first value, which can refer back to the owner.
    let fields: Fields | undefined;
    for (
      let obj = source;
      obj && obj !== Object.prototype && obj !== Function.prototype;
      obj = target === source && Object.getPrototypeOf(obj)
    ) {
      for (const key of Reflect.ownKeys(obj)) {
        fields ||= administration(target);
        if (
          obj !== source
            ? key === 'constructor' || Object.hasOwn(target, key)
            : key === fieldsKey
        )
          continue;
        const desc = Object.getOwnPropertyDescriptor(obj, key)!;
        const ann =
          annotations != null && Object.hasOwn(annotations, key)
            ? (annotations[key] ?? true)
            : !manual;
        if (!ann) {
          if (target !== source) Object.defineProperty(target, key, desc);
          continue;
        }
        let { value, get, set } = desc;
        let wrap;
        if (isFunction(value)) {
          if (ann === true ? options?.autoBind : ann[AnnotationKey.Wrap])
            value = value.bind(target);
          // A prototype method or explicit action/flow stays a method. An
          // inferred own callback goes through the same box as other fields.
          wrap =
            ann === true
              ? obj !== source && inferMethod
              : ann.bound
                ? ann
                : ann[AnnotationKey.Wrap];
        }
        if (wrap) {
          Object.defineProperty(target, key, {
            value: wrap(value),
            writable: true,
            configurable: true,
            enumerable: false,
          });
        } else if (!get && set) {
          Object.defineProperty(target, key, {
            get, // Clear any previous getter on an extendObservable target.
            // Only inferred record setters write new properties as plain fields.
            set: wrapAction(fields.proxy ? set.bind(fields.proxy) : set),
            configurable: true,
            enumerable: false,
          });
        } else {
          install(
            target,
            key,
            get
              ? new Derived(get, ann.options, target, desc)
              : new Box(value, enhance, ann.config ?? options),
            !get && desc.enumerable,
            fields,
          );
        }
      }
    }
    // Empty records and classes are observable too.
    fields ||= administration(target);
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
  return apply(target, target, annotations, options, true);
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
