import { isFunction, GraphKey, ReactionKey, ScopeKey } from './shared.js';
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

interface Once {
  timeout(fail: (error: unknown) => void): ReturnType<typeof setTimeout> | undefined;
  abort?: Lambda;
  reject?: (error: unknown) => void;
}

type After<T> = (next: T, tracker: Reaction, handle: IReactionContext, clean: Lambda) => void;

// Only scheduling, ownership and cleanup live here. Evaluation-specific behavior
// is supplied by each public operation, so unused kinds can be tree-shaken.
function watch<T>(
  read: (r: IReactionContext) => T,
  options: IAutorunOptions = {},
  after?: After<T>,
  synchronous?: () => boolean,
  once?: Once,
): IReactionDisposer {
  const owner = state[GraphKey.Context];
  let queue = owner?.[ScopeKey.Pending];
  let unregister: Lambda | undefined;
  let cleanups: Lambda[] | undefined;
  const clean = () => cleanups?.length && untracked(() => disposeAll(cleanups!));
  const { signal, delay, scheduler } = options;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tracker = new Reaction(
    options.name ?? '',
    scheduler || delay
      ? () => {
          try {
            if (synchronous?.()) run();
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
    if (timer !== undefined) clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
    try {
      tracker.dispose();
    } finally {
      clean();
    }
  };
  const abort = () => {
    stop();
    once?.abort?.();
  };
  stop[Symbol.dispose] = stop;
  const handle = {
    dispose: stop,
    onCleanup(fn: Lambda) {
      if (tracker.disposed) untracked(fn);
      else (cleanups ??= []).push(fn);
    },
  };

  const track = once ? (read as () => T) : () => read(handle);
  const evaluate = () => {
    if (!synchronous) clean();
    const next = tracker.track(track) as T;
    if (!tracker.disposed) after?.(next, tracker, handle, clean);
  };

  function run() {
    try {
      transaction(!owner || owner.destroyed ? evaluate : () => owner.run(evaluate));
    } catch (e) {
      fail(e);
    }
  }

  function fail(e: unknown) {
    const handler = once?.reject || options.onError;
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
    if (once) timer = once.timeout(fail);
    tracker[ReactionKey.Dirty] = tracker.stale = true;
    transaction(() => state[GraphKey.Queue].push(tracker));
  }
  // Before commit, the owner must be able to settle pending when() without an abort listener.
  if (!options.manualCleanup) unregister = owner?.onDestroy(abort);
  if (queue) queue.add(start);
  else start();
  return stop;
}

export const autorun = (view: (r: IReactionContext) => unknown, options?: IAutorunOptions) =>
  watch(view, options);

export function reaction<T, Immediate extends boolean = false>(
  expression: (r: IReactionPublic) => T,
  effect: (
    next: T,
    old: Immediate extends true ? T | undefined : T,
    r: IReactionContext,
  ) => void,
  options: IReactionOptions<T, Immediate> = {},
): IReactionDisposer {
  if (!effect) return watch(expression, options);
  let value: T;
  let initialized = false;
  return watch(
    expression,
    options,
    (next, tracker, handle, clean) => {
      const old = value;
      const fire = initialized ? !equals(old, next, options.equals) : options.fireImmediately;
      value = next;
      initialized = true;
      if (fire)
        runInAction(() => {
          clean();
          if (!tracker.disposed)
            effect(next, old as Immediate extends true ? T | undefined : T, handle);
        });
    },
    () => !initialized,
  );
}

export interface IWhenOptions extends ScopeOptions {
  name?: string;
  timeout?: number;
  signal?: AbortSignal;
  onError?: (error: any) => void;
}

export type CancellablePromise<T> = Promise<T> & { cancel(): void };

function watchOnce(
  predicate: () => boolean,
  effect: Lambda,
  options?: IWhenOptions,
  reject?: (error: unknown) => void,
) {
  return watch(
    predicate,
    options,
    (next, _, handle) => {
      if (next) {
        handle.dispose();
        runInAction(effect);
      }
    },
    undefined,
    {
      timeout: (fail) =>
        options?.timeout != null
          ? setTimeout(fail, options.timeout, Error('WHEN_TIMEOUT'))
          : undefined,
      abort: reject && (() => reject(Error('WHEN_ABORTED'))),
      reject,
    },
  );
}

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
  if (isFunction(effect)) return watchOnce(predicate, effect, options);
  let cancel!: Lambda;
  return Object.assign(
    new Promise<void>((resolve, reject) => {
      const stop = watchOnce(predicate, resolve, effect, reject);
      cancel = () => {
        reject(Error('WHEN_CANCELLED'));
        stop();
      };
    }),
    { cancel },
  );
}
