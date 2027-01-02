import { AtomKey, DEV, isFunction, GraphKey, ReactionKey, ScopeKey } from './shared.js';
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
  /** Register synchronous cleanup before the next run and on disposal.
   * [**documentation**](https://js2me.github.io/xmob/api/autorun.html#cleanup-example)
   */
  onCleanup(fn: Lambda): void;
}

interface ScopeOptions {
  /** Keep the subscription alive until explicitly stopped.
   * [**documentation**](https://js2me.github.io/xmob/api/autorun.html#options)
   */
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

// Keep each subscription's evaluation in its own entry point so an autorun-only
// bundle can omit comparisons, one-shot effects and wait cancellation.
function watch(
  createRunner: (tracker: Reaction, handle: IReactionContext, clean: Lambda) => Lambda,
  options: IAutorunOptions = {},
  // A reaction reads its first value synchronously, even with a scheduler.
  needsInitialValue?: () => boolean,
  // Pass the timeout handler at activation. A call without it signals an abort.
  manageWait?: (fail?: (error: unknown) => void) => ReturnType<typeof setTimeout> | undefined,
  reject?: (error: unknown) => void,
): IReactionDisposer {
  const owner = state[GraphKey.Context];
  let queue = owner?.[ScopeKey.Pending];
  let unregister: Lambda | undefined;
  const cleanups: Lambda[] = [];
  const clean = () => cleanups.length && untracked(() => disposeAll(cleanups));
  const { signal, delay, scheduler } = options;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const tracker = new Reaction(
    options.name ?? '',
    scheduler || delay
      ? () => {
          try {
            if (needsInitialValue?.()) run();
            else if (scheduler) scheduler(run);
            else timer = setTimeout(run, delay);
          } catch (error) {
            stop();
            throw error;
          }
        }
      : run,
    // Only the tracked autorun callback gets the default logger. Cleanup failures propagate.
    needsInitialValue || manageWait || options.onError
      ? undefined
      : (error, reader) => {
          try {
            if (DEV) console.error('Uncaught error in autorun', reader.name, error);
            else console.error('xmob #12');
          } catch (cause) {
            stop();
            throw cause;
          }
        },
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
    manageWait?.();
  };

  const evaluate = createRunner(
    tracker,
    {
      dispose: stop,
      onCleanup(fn: Lambda) {
        if (tracker.disposed) untracked(fn);
        else {
          // Another reader may register cleanup on this handle before its turn.
          tracker[ReactionKey.View] = undefined;
          cleanups.push(fn);
        }
      },
    },
    clean,
  );

  function start() {
    queue = undefined;
    if (signal?.aborted || owner?.destroyed) return abort();
    signal?.addEventListener('abort', abort);
    timer = manageWait?.(fail);
    tracker[ReactionKey.Dirty] = tracker.stale = true;
    state[GraphKey.Checking]?.[AtomKey.Notify]();
    transaction(() => state[GraphKey.Queue].push(tracker));
  }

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
      if (manageWait) stop();
      if (!handler) throw e;
      untracked(() => handler(e));
    } catch (error) {
      stop();
      throw error;
    }
  }

  stop[Symbol.dispose] = stop;
  // Before commit, the owner must be able to settle pending when() without an abort listener.
  if (!options.manualCleanup) unregister = owner?.onDestroy(abort);
  if (queue) queue.add(start);
  else start();
  return stop;
}

export const autorun = (view: (r: IReactionContext) => unknown, options?: IAutorunOptions) =>
  watch((tracker, handle, clean) => {
    const readView = () => view(handle);
    // Keep the same handle and dependency tracking, skipping the scope and
    // scheduling wrappers until the first cleanup is registered.
    if (!options && !state[GraphKey.Context]) tracker[ReactionKey.View] = readView;
    return () => {
      clean();
      // Cleanup may dispose the tracker. A view disposing itself still ran.
      if (DEV ? process.env.NODE_ENV !== 'production' : false) if (tracker.disposed) return;
      (DEV ? process.env.NODE_ENV !== 'production' : false) &&
      (options?.scheduler || options?.delay) &&
      state.devtools?.trackScheduled
        ? state.devtools.trackScheduled(tracker, readView)
        : tracker.track(readView);
      if (DEV ? process.env.NODE_ENV !== 'production' : false)
        state.devtools?.effect?.(tracker);
    };
  }, options);

export const reaction = <T, Immediate extends boolean = false>(
  expression: (r: IReactionPublic) => T,
  effect: (
    next: T,
    old: Immediate extends true ? T | undefined : T,
    r: IReactionContext,
  ) => void,
  options: IReactionOptions<T, Immediate> = {},
): IReactionDisposer => {
  let value: T;
  let first = true;
  return watch(
    (tracker, handle, clean) => {
      const readValue = () => expression(handle);
      return () => {
        const next = (
          (DEV ? process.env.NODE_ENV !== 'production' : false) &&
          (options?.scheduler || options?.delay) &&
          state.devtools?.trackScheduled
            ? state.devtools.trackScheduled(tracker, readValue)
            : tracker.track(readValue)
        ) as T;
        if (tracker.disposed) return;
        const old = value;
        const fire = first ? options.fireImmediately : !equals(old, next, options.equals);
        first = false;
        value = next;
        if (fire)
          runInAction(() => {
            clean();
            if (!tracker.disposed) {
              if (DEV ? process.env.NODE_ENV !== 'production' : false)
                state.devtools?.effect?.(tracker);
              effect(next, old, handle);
            }
          });
      };
    },
    options,
    () => first,
  );
};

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
  function wait(callback: Lambda, opts?: IWhenOptions, reject?: (error: unknown) => void) {
    return watch(
      (tracker, handle) => () => {
        if (tracker.track(predicate) && !tracker.disposed) {
          handle.dispose();
          if (DEV ? process.env.NODE_ENV !== 'production' : false)
            state.devtools?.effect?.(tracker);
          runInAction(callback);
        }
      },
      opts,
      undefined,
      (fail) => {
        if (!fail) {
          reject?.(Error('WHEN_ABORTED'));
          return;
        }
        if (opts?.timeout != null) return setTimeout(fail, opts.timeout, Error('WHEN_TIMEOUT'));
      },
      reject,
    );
  }

  if (isFunction(effect)) return wait(effect, options);
  let cancel!: Lambda;
  return Object.assign(
    new Promise<void>((resolve, reject) => {
      const stop = wait(resolve, effect, reject);
      cancel = () => {
        reject(Error('WHEN_CANCELLED'));
        stop();
      };
    }),
    { cancel },
  );
}
