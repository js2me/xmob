import { DEV, isFunction, GraphKey, ReactionKey, ScopeKey } from './shared.js';
import {
  type IEqualsComparer,
  type IReactionDisposer,
  type IReactionPublic,
  type Lambda,
  Reaction,
  equals,
  state,
  runInAction,
  transaction,
  untracked,
} from './graph.js';

import { disposeAll } from './context.js';

export interface IReactionContext extends IReactionPublic {
  /** Register synchronous cleanup before the next run and on disposal. */
  onCleanup(fn: Lambda): void;
}

interface ScopeOptions {
  /** Keep the subscription alive until explicitly stopped. */
  manualCleanup?: boolean;
}

export interface IAutorunOptions extends ScopeOptions {
  name?: string;
  delay?: number;
  scheduler?: (run: Lambda) => void;
  onError?: (error: any) => void;
  signal?: AbortSignal;
}
export interface IReactionOptions<
  T,
  Immediate extends boolean = boolean,
> extends IAutorunOptions {
  equals?: IEqualsComparer<T>;
  fireImmediately?: Immediate;
}

function watch<T>(
  read: (r: IReactionContext) => T,
  effect?: (next: T, old: T, r: IReactionContext) => void,
  options: IReactionOptions<T> & IWhenOptions = {},
  once?: Lambda,
  reject?: (e: unknown) => void,
): IReactionDisposer {
  const owner = state[GraphKey.Context];
  let queue = owner?.[ScopeKey.Pending];
  let unregister: Lambda | undefined;
  const cleanups: Lambda[] = [];
  const clean = () => cleanups.length && untracked(() => disposeAll(cleanups));
  const { signal, delay, scheduler } = options;
  let value: T, timer: ReturnType<typeof setTimeout>;
  // Seed reaction's previous value synchronously; autorun/when can run on invalidation.
  let initialized = !effect;
  const tracker = new Reaction(
    options.name ?? '',
    scheduler || delay
      ? () => {
          try {
            if (!initialized) run();
            else if (scheduler) scheduler(run);
            else timer = setTimeout(run, delay);
          } catch (error) {
            stop();
            throw error;
          }
        }
      : run,
  );

  const stop = () => {
    queue?.delete(start);
    unregister?.();
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
    try {
      tracker.dispose();
    } finally {
      clean();
    }
  };
  const abort = () => {
    stop();
    reject?.(Error('WHEN_ABORTED'));
  };
  stop[Symbol.dispose] = stop;
  const handle = {
    dispose: stop,
    onCleanup(fn: Lambda) {
      if (tracker.disposed) untracked(fn);
      else cleanups.push(fn);
    },
  };

  const track = once ? (read as () => T) : () => read(handle);
  const evaluate = () => {
    if (!effect) clean();
    // Allow local dead-code elimination while guarding unbundled ESM without process.
    const next = (
      (DEV ? process.env.NODE_ENV !== 'production' : false) &&
      (scheduler || delay) &&
      state.devtools?.trackScheduled
        ? state.devtools.trackScheduled(tracker, track)
        : tracker.track(track)
    ) as T;
    if (DEV ? process.env.NODE_ENV !== 'production' : false)
      if (!effect && !once) state.devtools?.effect?.(tracker);
    if (tracker.disposed) return;
    if (effect) {
      const old = value;
      const fire = initialized ? !equals(old, next, options.equals) : options.fireImmediately;
      value = next;
      initialized = true;
      if (fire)
        runInAction(() => {
          clean();
          if (!tracker.disposed) {
            if (DEV ? process.env.NODE_ENV !== 'production' : false)
              state.devtools?.effect?.(tracker);
            effect(next, old, handle);
          }
        });
    } else if (next && once) {
      stop();
      if (DEV ? process.env.NODE_ENV !== 'production' : false)
        state.devtools?.effect?.(tracker);
      runInAction(once);
    }
  };

  function run() {
    try {
      transaction(!owner || owner.destroyed ? evaluate : () => owner.run(evaluate));
    } catch (e) {
      fail(e);
    }
  }

  function fail(e: unknown) {
    const handler = reject || options.onError;
    try {
      if (once) stop();
      if (!handler) throw e;
      untracked(() => handler(e));
    } catch (error) {
      stop();
      throw error;
    }
  }

  function start() {
    queue = undefined;
    if (signal?.aborted || owner?.destroyed) return abort();
    signal?.addEventListener('abort', abort);
    if (options.timeout != null && once)
      timer = setTimeout(fail, options.timeout, Error('WHEN_TIMEOUT'));
    tracker[ReactionKey.Dirty] = tracker.stale = true;
    transaction(() => state[GraphKey.Queue].push(tracker));
  }
  // Before commit, the owner must be able to settle pending when() without an abort listener.
  if (!options.manualCleanup) unregister = owner?.onDestroy(abort);
  if (queue) queue.add(start);
  else start();
  return stop;
}

export const autorun = (view: (r: IReactionContext) => unknown, options?: IAutorunOptions) => {
  return watch(view, undefined, options);
};

export const reaction: <T, Immediate extends boolean = false>(
  expression: (r: IReactionPublic) => T,
  effect: (
    next: T,
    old: Immediate extends true ? T | undefined : T,
    r: IReactionContext,
  ) => void,
  options?: IReactionOptions<T, Immediate>,
) => IReactionDisposer = watch;

export interface IWhenOptions extends ScopeOptions {
  name?: string;
  timeout?: number;
  signal?: AbortSignal;
  onError?: (error: any) => void;
}

export type CancellablePromise<T> = Promise<T> & { cancel(): void };

export function when(
  predicate: () => boolean,
  options?: IWhenOptions,
): CancellablePromise<void>;
export function when(
  predicate: () => boolean,
  effect: Lambda,
  options?: IWhenOptions,
): IReactionDisposer;
export function when(
  predicate: () => boolean,
  effect?: Lambda | IWhenOptions,
  options?: IWhenOptions,
): CancellablePromise<void> | IReactionDisposer {
  if (isFunction(effect)) return watch(predicate, undefined, options, effect);
  let cancel!: Lambda;
  return Object.assign(
    new Promise<void>((resolve, reject) => {
      const stop = watch(predicate, undefined, effect, resolve, reject);
      cancel = () => {
        reject(Error('WHEN_CANCELLED'));
        stop();
      };
    }),
    { cancel },
  );
}
