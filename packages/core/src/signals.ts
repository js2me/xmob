import {
  Atom,
  _getGlobalState,
  runInAction,
  untracked,
  type IEqualsComparer,
  type Lambda,
} from './graph.js';
import { Derived } from './computed.js';
import { autorun } from './effects.js';
import { getCurrentInjector, pending } from './context.js';
import type { Injector } from './di.js';

export { untracked, transaction as batch } from './graph.js';

export type Signal<T> = () => T;
export interface WritableSignal<T> extends Signal<T> {
  set(value: T): void;
  update(fn: (current: T) => T): void;
  asReadonly(): Signal<T>;
}

export interface SignalOptions<T> {
  equal?: IEqualsComparer<T>;
}

export function signal<T>(value: T, options: SignalOptions<T> = {}): WritableSignal<T> {
  const atom = new Atom();
  const read = () => {
    atom.reportObserved();
    return value;
  };
  function set(next: T) {
    runInAction(() => {
      if ((options.equal ?? Object.is)(value, next)) return;
      value = next;
      atom.reportChanged();
    });
  }
  return Object.assign(() => read(), {
    set,
    update: (fn: (current: T) => T) => set(fn(value)),
    asReadonly: () => read,
  });
}

export function computed<T>(read: Signal<T>, options: SignalOptions<T> = {}): Signal<T> {
  const derived = new Derived(read, { equals: options.equal });
  const state = _getGlobalState();
  let revision = -1;
  let value: T;
  return () => {
    // Outside a tracked computation, cache between writes without pinning a
    // subscription. Observed signals use the graph's precise invalidation.
    if (state.active || derived.observers.size) return derived.get();
    if (state.revision !== revision) {
      const next = derived.get();
      if (revision < 0 || !(options.equal ?? Object.is)(value, next)) value = next;
      revision = state.revision;
    }
    return value;
  };
}

export interface EffectRef extends Disposable {
  destroy(): void;
}
export interface EffectOptions {
  injector?: Injector;
  manualCleanup?: boolean;
}

export function effect(
  fn: (onCleanup: (cleanup: Lambda) => void) => void,
  options: EffectOptions = {},
): EffectRef {
  const scope = options.injector ?? getCurrentInjector();
  if (scope?.destroyed) throw new Error('Injector destroyed');
  const cleanups: Lambda[] = [];
  const clean = () =>
    untracked(() => {
      const errors = [];
      while (cleanups.length) {
        try {
          cleanups.pop()!();
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length) throw new AggregateError(errors, 'Effect cleanup failed');
    });

  let stop: Lambda | undefined;
  let unregister: Lambda | undefined;
  let queue = getCurrentInjector()?.[pending] ?? scope?.[pending];
  function destroy() {
    queue?.delete(start);
    unregister?.();
    stop?.();
    clean();
  }

  function run() {
    clean();
    fn((cleanup) => cleanups.push(cleanup));
  }

  function start() {
    queue = undefined;
    if (scope?.destroyed) return;
    stop = autorun(() => (scope && !scope.destroyed ? scope.run(run) : run()), {
      onError: (error) => {
        destroy();
        throw error;
      },
    });
    if (!options.manualCleanup) unregister = scope?.onDestroy(destroy);
  }
  if (queue) queue.add(start);
  else start();
  return { destroy, [Symbol.dispose]: destroy };
}
