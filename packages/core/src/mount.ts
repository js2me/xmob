import { isFunction, ScopeKey } from './shared.js';
import { getCurrentInjector } from './context.js';
import type { OnMount } from './component.js';
import type { Injector } from './di.js';

// Re-enter the declaring scope so inject() works in delayed arguments and hooks.
export function afterMount(owner: Injector, start: () => void) {
  const queue = owner[ScopeKey.Pending];
  if (queue) queue.add(() => owner.run(start));
  else owner.run(start);
}

const checkAbort = (signal: AbortSignal) => (error: unknown) => {
  if (!signal.aborted || (error !== signal.reason && (error as Error)?.name !== 'AbortError'))
    throw error;
};

export function mountModel(owner: Injector, model: object) {
  if (!('onMount' in model)) return;
  afterMount(owner, () => {
    const mount = (model as Partial<OnMount>).onMount;
    if (!isFunction(mount)) return;
    // onDestroy also runs a late disposer if the model closed during await.
    const attach = (stop: void | (() => void)) => {
      if (isFunction(stop)) owner.onDestroy(stop);
    };
    const result = mount.call(model, owner.signal);
    if (isFunction(result)) attach(result);
    else result?.then?.(attach, checkAbort(owner.signal));
  });
}

/** @internal Used by the Vite transform for discarded timer handles. */
export function mountTimer(
  start: () => number | ReturnType<typeof setTimeout>,
  interval = false,
) {
  const owner = getCurrentInjector();
  if (!owner) return void start();
  afterMount(owner, () => {
    const id = start();
    owner.onDestroy(() => (interval ? clearInterval(id) : clearTimeout(id)));
  });
}

/** @internal Keep the entire promise chain lazy, including browser-only arguments. */
export function mountFetch(
  run: (wrap: (request: typeof fetch) => typeof fetch) => Promise<unknown>,
) {
  const owner = getCurrentInjector();
  if (!owner) return void run((request) => request);
  afterMount(owner, () => {
    // A delayed request may compose a new signal after run() returns.
    // Read it when the rejection arrives.
    let signal = owner.signal;
    run((request) => (input, init) => {
      const previous =
        init?.signal === undefined && typeof input === 'object' && 'signal' in input
          ? input.signal
          : init?.signal;
      if (previous && previous !== signal) signal = AbortSignal.any([signal, previous]);
      return request(input, { ...init, signal });
    }).catch((error) => checkAbort(signal)(error));
  });
}
