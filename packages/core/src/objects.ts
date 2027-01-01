import {
  AnnotationKey,
  isFunction,
  DEV,
  fail,
  GraphKey,
  state,
  hasOwn,
  defineProperty,
  getPrototypeOf,
  getOwnPropertyDescriptor,
} from './shared.js';
import { wrapAction } from './action.js';
import { createDerived } from './computed.js';
import { Atom, type KeyedAtom, runInAction, transaction, untracked } from './graph.js';
import {
  FieldKey,
  type Fields,
  fieldsKey,
  getAtom,
  administration,
  changeKey,
  trackKeys,
} from './metadata.js';
import {
  createBox,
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
): any {
  if (state[GraphKey.Active])
    return untracked(() => apply(target, source, annotations, options, manual));
  // Collect keys before metadata; register the owner before converting self-references.
  let fields: Fields | undefined;
  for (
    let obj = source;
    obj && obj !== Object.prototype && obj !== Function.prototype;
    obj = target === source && getPrototypeOf(obj)
  ) {
    for (const key of Reflect.ownKeys(obj)) {
      fields ||= administration(target);
      if (obj !== source ? key === 'constructor' || hasOwn(target, key) : key === fieldsKey)
        continue;
      const desc = getOwnPropertyDescriptor(obj, key)!;
      const ann =
        annotations && hasOwn(annotations, key) ? (annotations[key] ?? true) : !manual;
      if (!ann) {
        if (target !== source) defineProperty(target, key, desc);
        continue;
      }
      let { value, get, set } = desc;
      let wrap;
      if (isFunction(value)) {
        if (ann === true ? options?.autoBind : ann[AnnotationKey.Wrap])
          value = value.bind(target);
        // Prototype/explicit methods stay methods; inferred callbacks become observable
        // fields.
        wrap =
          ann === true
            ? obj !== source && inferMethod
            : ann.bound
              ? ann
              : ann[AnnotationKey.Wrap];
      }
      if (wrap) {
        defineProperty(target, key, {
          value: wrap(value),
          writable: true,
          configurable: true,
          enumerable: false,
        });
      } else if (!get && set) {
        defineProperty(target, key, {
          get, // Clear any previous getter on an extendObservable target.
          // Only inferred record setters write new properties as plain fields.
          set: wrapAction(fields[FieldKey.Target] ? set.bind(fields[FieldKey.Target]) : set),
          configurable: true,
          enumerable: false,
        });
      } else {
        install(
          target,
          key,
          get
            ? createDerived(get, ann.options, target, desc)
            : createBox(value, enhance, ann.config ?? options),
          !get && desc.enumerable,
          fields,
        );
      }
    }
  }
  fields ||= administration(target);
  // Only register stores outside DI and nested conversions.
  if (
    (DEV ? process.env.NODE_ENV !== 'production' : false) &&
    !state[GraphKey.Context] &&
    (target === source || options?.name)
  )
    state.devtools?.store(target, options?.name);
  return target;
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
    createRecord(Object.create(getPrototypeOf(props)), enhance, options),
    props,
    annotations,
    options,
  );
}

// Reuse record key tracking without bringing deep conversion into model bundles.
export function createRecord(
  target: object,
  convert?: typeof enhance,
  options?: CreateObservableOptions,
) {
  const keys: KeyedAtom = new Atom();
  const fields = administration(target);
  const proxy: any = trackKeys(
    target,
    keys,
    {
      get(target, key) {
        const field = fields[FieldKey.View] && fields.get(key);
        if (field && hasOwn(target, key)) return field.get!();
        if (!(key in target)) keys.reportObserved(administration(keys), key);
        return Reflect.get(target, key, proxy);
      },
      defineProperty(target, key, descriptor) {
        // A custom accessor may depend on receiving the public proxy.
        fields[FieldKey.View] = null;
        return Reflect.defineProperty(target, key, descriptor);
      },
      set(target, key, value) {
        if (hasOwn(target, key)) return Reflect.set(target, key, value, proxy);
        install(target, key, createBox(value, convert, options), true, fields);
        transaction(() => changeKey(keys, key));
        return true;
      },
    },
    fields,
  );
  return (fields[FieldKey.View] = proxy);
}
