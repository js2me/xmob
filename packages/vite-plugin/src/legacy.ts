import * as core from '@xmob/core/mobx';

export * from '#native-core';

type Callable = (...args: any[]) => any;
const pending = new WeakMap<object, Map<PropertyKey, Callable | undefined>>();
const originals = new WeakMap<Callable, Callable>();

function annotations(target: object) {
  let own = pending.get(target);
  if (!own) pending.set(target, (own = new Map()));
  return own;
}

function collect(target: object) {
  const own = annotations(target);
  const result = Object.create(null);
  for (let owner = target; owner; owner = Object.getPrototypeOf(owner)) {
    const stored = pending.get(owner);
    if (!stored) continue;
    for (const [key, annotation] of stored) {
      if (!annotation || !(key in target) || (owner !== target && own.has(key))) continue;
      result[key] = annotation;
      // Не применяем унаследованный декоратор повторно после super().
      own.set(key, undefined);
    }
  }
  return result;
}

// Ядро различает аннотации методов по ссылке.
function unwrap<T>(map: T): T {
  if (!map || typeof map !== 'object') return map;
  const source = map as Record<PropertyKey, Callable>;
  const result = Object.create(null);
  let changed = false;
  for (const key of Reflect.ownKeys(source)) {
    const value = source[key];
    const annotation = originals.get(value);
    if (annotation) changed = true;
    result[key] = annotation ?? value;
  }
  return changed ? result : map;
}

function legacy<T extends Callable>(annotation: T, invoke: Callable = annotation): T {
  function decorate(target: object, key?: unknown, options?: unknown) {
    if (typeof key === 'string' || typeof key === 'symbol') {
      annotations(target).set(key, annotation);
      return;
    }
    return invoke(target, key, options);
  }
  originals.set(decorate, annotation);
  return Object.assign(decorate, annotation);
}

export const makeObservable: typeof core.makeObservable = (target, map, options) =>
  core.makeObservable(target, map == null ? collect(target) : unwrap(map), options);
export const makeAutoObservable: typeof core.makeAutoObservable = (target, map, options) =>
  core.makeAutoObservable(target, unwrap(map), options);
export const extendObservable: typeof core.extendObservable = (target, props, map, options) =>
  core.extendObservable(target, props, unwrap(map), options);

const object: typeof core.observable.object = (props, map, options) =>
  core.observable.object(props, unwrap(map), options);

export const observableRef: typeof core.observableRef = /* @__PURE__ */ legacy(
  core.observableRef,
);
export const observableDeep: typeof core.observableDeep = /* @__PURE__ */ legacy(
  core.observableDeep,
);
export const observableStruct: typeof core.observableStruct = /* @__PURE__ */ legacy(
  core.observableStruct,
);
export const observableShallow: typeof core.observableShallow = /* @__PURE__ */ legacy(
  core.observableShallow,
);
export const observable: typeof core.observable = /* @__PURE__ */ Object.assign(
  /* @__PURE__ */ legacy(core.observable, (value, map, options) =>
    core.observable(value, unwrap(map), options),
  ),
  {
    ref: observableRef,
    deep: observableDeep,
    struct: observableStruct,
    shallow: observableShallow,
    object,
  },
);

export const computedStruct: typeof core.computedStruct = /* @__PURE__ */ legacy(
  core.computedStruct,
);
export const computed: typeof core.computed = /* @__PURE__ */ Object.assign(
  /* @__PURE__ */ legacy(core.computed, (value, options) =>
    typeof value === 'function' ? core.computed(value, options) : legacy(core.computed(value)),
  ),
  { struct: computedStruct },
);

export const actionBound: typeof core.actionBound = /* @__PURE__ */ legacy(core.actionBound);
export const action: typeof core.action = /* @__PURE__ */ Object.assign(
  /* @__PURE__ */ legacy(core.action, (value, context) =>
    typeof value === 'string' && !context ? action : core.action(value, context),
  ),
  { bound: actionBound },
);

export const flowBound: typeof core.flowBound = /* @__PURE__ */ legacy(core.flowBound);
export const flow: typeof core.flow = /* @__PURE__ */ Object.assign(
  /* @__PURE__ */ legacy(core.flow),
  { bound: flowBound },
);
