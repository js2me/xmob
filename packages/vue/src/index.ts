import { isObservable, Reaction, values } from '@xmob/core';
import {
  computed as vueComputed,
  effectScope,
  getCurrentInstance,
  getCurrentScope,
  isReactive,
  onBeforeUnmount,
  onScopeDispose,
  shallowRef,
  triggerRef,
  watch as vueWatch,
  watchEffect as vueWatchEffect,
  type ComponentInternalInstance,
  type ComputedGetter,
  type DebuggerOptions,
  type WatchHandle,
  type WatchOptions,
  type WritableComputedOptions,
} from 'vue';

type Fn = (...args: any[]) => any;

// Only invalidate Vue's reader. Vue owns scheduling, caching and tracking its own refs.
function tracker() {
  const signal = shallowRef();
  const reaction = new Reaction('Vue', () => triggerRef(signal));
  return {
    run(fn: Fn, receiver: unknown, args: unknown[]) {
      // Vue computed refs can still be read after their original scope stops.
      if (reaction.disposed) return fn.apply(receiver, args);
      void signal.value;
      return reaction.track(() => fn.apply(receiver, args));
    },
    dispose: () => reaction.dispose(),
  };
}

const renders = /* @__PURE__ */ new WeakMap<
  ComponentInternalInstance,
  ReturnType<typeof tracker>
>();

function render(fn: Fn) {
  return function (this: unknown, ...args: unknown[]) {
    const instance = getCurrentInstance()!;
    let reader = renders.get(instance);
    if (!reader) {
      renders.set(instance, (reader = tracker()));
      onBeforeUnmount(reader.dispose, instance);
    }
    return reader.run(fn, this, args);
  };
}

function inline(result: any) {
  return typeof result === 'function' ? render(result) : result;
}

/** @internal Vue compiles templates to a render method or a function returned by setup. */
export function bindComponent(component: { render?: Fn; setup?: Fn }) {
  const { setup } = component;
  if (component.render) component.render = render(component.render);
  else if (setup) {
    component.setup = (props, context) => {
      const result = setup(props, context);
      return result instanceof Promise ? result.then(inline) : inline(result);
    };
  }
  return component;
}

// A computed created outside setup can outlive every component that reads it.
const detached = /* @__PURE__ */ new FinalizationRegistry<() => void>((dispose) => dispose());

function tracked<F extends Fn>(fn: F): F {
  const reader = tracker();
  function read(this: unknown, ...args: unknown[]) {
    return reader.run(fn, this, args);
  }
  if (getCurrentScope()) onScopeDispose(reader.dispose);
  else detached.register(read, reader.dispose);
  return read as F;
}

/** @internal */
export const computed: typeof vueComputed = ((
  source: ComputedGetter<any> | WritableComputedOptions<any>,
  options?: DebuggerOptions,
) =>
  typeof source === 'function'
    ? vueComputed(tracked(source), options)
    : vueComputed(
        { get: tracked(source.get), set: source.set },
        options,
      )) as typeof vueComputed;

// A watch handle can be stopped before the enclosing component unmounts.
function watchScoped(start: (stop: () => void) => WatchHandle): WatchHandle {
  const scope = effectScope();
  const stop = () => scope.stop();
  try {
    const { pause, resume } = scope.run(() => start(stop))!;
    return Object.assign(stop, { stop, pause, resume });
  } catch (error) {
    stop();
    throw error;
  }
}

/** @internal */
export const watchEffect: typeof vueWatchEffect = (effect, options) =>
  watchScoped(() => vueWatchEffect(tracked(effect), options));

// Vue traverses a deep source after the getter returns, outside Reaction.track.
function readDeep(value: any, depth: number, seen = new Map<object, number>()) {
  if (depth <= 0 || !isObservable(value) || (seen.get(value) ?? 0) >= depth) return;
  seen.set(value, depth);
  for (const child of values(value)) readDeep(child, depth - 1, seen);
}

/** @internal */
export const watch: typeof vueWatch = (source: any, callback: Fn, options?: WatchOptions) => {
  if (typeof source !== 'function' && (!Array.isArray(source) || isReactive(source)))
    return vueWatch(source, callback, options);
  const wrap = (item: any) => {
    if (typeof item !== 'function') return item;
    const deep = options?.deep;
    if (!deep) return tracked(item);
    return tracked(() => {
      const result = item();
      readDeep(result, deep === true ? Infinity : deep);
      return result;
    });
  };
  return watchScoped((stop) =>
    vueWatch(
      Array.isArray(source) ? source.map(wrap) : wrap(source),
      options?.once
        ? (...args) => {
            try {
              return callback(...args);
            } finally {
              stop();
            }
          }
        : callback,
      options,
    ),
  );
};
