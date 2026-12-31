import {
  AnnotationKey,
  AtomKey,
  isFunction,
  DEV,
  fail,
  GraphKey,
  state,
  hasOwn,
  defineProperty,
  getPrototypeOf,
} from './shared.js';
import { wrapAction } from './action.js';
import { Derived } from './computed.js';
import { Atom, runInAction, transaction, untracked } from './graph.js';
import {
  type Fields,
  fieldsKey,
  getAtom,
  administration,
  changeKey,
  observeKey,
  deleteTrackedKey,
  recordAtom,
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
  receiver = target,
  manual?: boolean,
  initialFields?: Fields,
) {
  return untracked(() => {
    // Collect keys before metadata; register the owner before converting self-references.
    let fields = initialFields;
    let valueDescriptor: PropertyDescriptor | undefined;
    for (
      let obj = source;
      obj && obj !== Object.prototype && obj !== Function.prototype;
      obj = target === source && getPrototypeOf(obj)
    ) {
      for (const key of Reflect.ownKeys(obj)) {
        fields ||= administration(target);
        if (obj !== source ? key === 'constructor' || hasOwn(target, key) : key === fieldsKey)
          continue;
        const desc = Object.getOwnPropertyDescriptor(obj, key)!;
        const ann =
          annotations != null && hasOwn(annotations, key)
            ? (annotations[key] ?? true)
            : !manual;
        if (!ann) {
          if (target !== source) defineProperty(target, key, desc);
          continue;
        }
        let { value, get, set } = desc;
        if (initialFields && ann === true && !get && !set && !isFunction(value)) {
          // Fresh records bind value fields directly; no shared class descriptor lookup.
          const atom = new Box(value, enhance, (ann as any).config ?? options);
          fields.set(key, atom);
          // The raw target copies the descriptor synchronously; reuse it within this record.
          const descriptor = (valueDescriptor ??= {
            get: undefined,
            set: undefined,
            configurable: true,
            enumerable: false,
          });
          descriptor.get = atom.get;
          descriptor.set = atom.set;
          descriptor.enumerable = desc.enumerable;
          defineProperty(target, key, descriptor);
          continue;
        }
        let wrap;
        if (isFunction(value)) {
          if (ann === true ? options?.autoBind : ann[AnnotationKey.Wrap])
            value = value.bind(receiver);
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
            set: wrapAction(fields.proxy ? set.bind(fields.proxy) : set),
            configurable: true,
            enumerable: false,
          });
        } else {
          install(
            target,
            key,
            get
              ? new Derived(get, ann.options, receiver, desc)
              : new Box(value, enhance, ann.config ?? options),
            !get && desc.enumerable,
            fields,
          );
        }
      }
    }
    fields ||= administration(target);
    // Only register stores outside DI and nested conversions.
    if (DEV && !state[GraphKey.Context] && (target === source || options?.name))
      state.devtools?.store(receiver, options?.name);
    return receiver;
  });
}

export function makeObservable<T extends object, K extends PropertyKey = never>(
  target: T,
  annotations?: AnnotationsMap<T, NoInfer<K>>,
  options?: CreateObservableOptions,
): T {
  return apply(target, target, annotations, options, target, true);
}

export function makeAutoObservable<T extends object, K extends PropertyKey = never>(
  target: T,
  overrides?: AnnotationsMap<T, NoInfer<K>>,
  options?: CreateObservableOptions,
): T {
  return apply(target, target, overrides, options);
}

const nativeCreate = Object.create;
const createIsNative =
  Function.prototype.toString.call(nativeCreate) === 'function create() { [native code] }';

export function object<T extends object>(
  props: T,
  annotations?: AnnotationsMap<T>,
  options?: CreateObservableOptions,
): T {
  const proto = getPrototypeOf(props);
  const create = Object.create;
  const native = createIsNative && create === nativeCreate;
  const target = native ? create(proto) : Reflect.apply(create, Object, [proto]);
  let fields: RecordFields;
  if (native) {
    fields = new Map() as RecordFields;
    defineProperty(target, fieldsKey, { value: fields });
  } else fields = administration(target) as RecordFields;
  const receiver = createRecord(target, enhance, options, fields);
  return apply(target, props, annotations, options, receiver, undefined, fields);
}

interface RecordFields extends Fields {
  // Keep the original root and receiver even if a custom array species wraps this view.
  recordView: object;
  convert?: typeof enhance;
  options?: CreateObservableOptions;
}

// A fresh record's backing object owns its metadata. All records can share these traps.
const recordHandlers: ProxyHandler<any> = {
  get(target, key) {
    const fields: RecordFields = target[fieldsKey];
    if (key === fieldsKey) return fields;
    if (!(key in target) && state[GraphKey.Active]) observeKey(recordAtom(fields, true)!, key);
    return Reflect.get(target, key, fields.recordView);
  },
  set(target, key, value) {
    const fields: RecordFields = target[fieldsKey];
    if (hasOwn(target, key)) return Reflect.set(target, key, value, fields.recordView);
    install(target, key, new Box(value, fields.convert, fields.options), true, fields);
    const index = recordAtom(fields);
    if (index) transaction(() => changeKey(index, key));
    return true;
  },
  deleteProperty(target, key) {
    const fields: RecordFields = target[fieldsKey];
    return deleteTrackedKey(target, key, fields);
  },
  ownKeys(target) {
    const fields: RecordFields = target[fieldsKey];
    if (state[GraphKey.Active]) recordAtom(fields, true)![AtomKey.Read]();
    return Reflect.ownKeys(target);
  },
  has(target, key) {
    if (state[GraphKey.Active]) observeKey(recordAtom(target[fieldsKey], true)!, key);
    return key in target;
  },
};

// Reuse record key tracking without bringing deep conversion into model bundles.
export function createRecord(
  target: object,
  convert?: typeof enhance,
  options?: CreateObservableOptions,
  fields = administration(target) as RecordFields,
) {
  fields.proxy = target;
  fields.convert = convert;
  fields.options = options;
  const proxy: any = new Proxy(target, recordHandlers);
  return (fields.view = fields.recordView = proxy);
}
