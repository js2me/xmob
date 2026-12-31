import { isFunction, ScopeKey } from './shared.js';
import { getCurrentInjector } from './context.js';
import type { OnMount } from './component.js';
import type { Injector } from './di.js';

// Enter the declaring scope for delayed injections.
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
    // A disposer returned after destruction still runs.
    const result = mount.call(model, owner.signal);
    if (isFunction(result)) owner.onDestroy(result);
    else
      result?.then?.((stop) => {
        if (isFunction(stop)) owner.onDestroy(stop);
      }, checkAbort(owner.signal));
  });
}

/** @internal Used by the Vite transform for discarded timer handles.
 * [**documentation**](https://js2me.github.io/xmob/ssr.html#automatic-requests-and-timers)
 */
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

/** @internal Keep the entire promise chain lazy, including browser-only arguments.
 * [**documentation**](https://js2me.github.io/xmob/ssr.html#automatic-requests-and-timers)
 */
export function mountFetch(
  run: (wrap: (request: typeof fetch) => typeof fetch) => Promise<unknown>,
) {
  const owner = getCurrentInjector();
  if (!owner) return void run((request) => request);
  afterMount(owner, () => {
    // Read the composed signal on rejection, not when starting the chain.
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
