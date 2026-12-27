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

export interface IAutorunOptions {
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

// All three subscriptions own one reaction, timer and abort listener.
// A reaction compares successive values. A when predicate stops on its first match.
function watch<T>(
  read: (r: IReactionPublic) => T,
  effect?: (next: T, old: T, r: IReactionPublic) => void,
  options: IReactionOptions<T> & IWhenOptions = {},
  once?: Lambda,
  reject?: (e: unknown) => void,
): IReactionDisposer {
  const signal = options.signal;
  let value: T, timer: ReturnType<typeof setTimeout>;
  let first = true;
  const tracker = new Reaction(options.name ?? '', () => {
    try {
      if (first && effect) run();
      else if (options.scheduler) options.scheduler.call(undefined, run);
      else if (options.delay) timer = setTimeout(run, options.delay);
      else run();
    } catch (error) {
      stop();
      throw error;
    }
  });

  const stop = () => {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
    tracker.dispose();
  };
  const abort = () => {
    stop();
    reject?.(Error('WHEN_ABORTED'));
  };
  stop[Symbol.dispose] = stop;
  const handle = { dispose: stop };

  const run = () => {
    try {
      transaction(() => {
        const next = tracker.track(once ? (read as () => T) : () => read(handle)) as T;
        if (tracker.disposed) return;
        if (effect) {
          const old = value;
          const fire = first ? options.fireImmediately : !equals(old, next, options.equals);
          value = next;
          first = false;
          if (fire) runInAction(() => effect(next, old, handle));
        } else if (next && once) {
          stop();
          runInAction(once);
        }
      });
    } catch (e) {
      fail(e);
    }
  };

  function fail(e: unknown) {
    const handler = reject || options.onError;
    if (once) stop();
    if (handler) {
      try {
        return untracked(() => handler(e));
      } catch (error) {
        e = error;
      }
    }
    stop();
    throw e;
  }

  const start = () => {
    if (tracker.disposed || signal?.aborted) return abort();
    signal?.addEventListener('abort', abort);
    if (options.timeout != null && once)
      timer = setTimeout(fail, options.timeout, Error('WHEN_TIMEOUT'));
    tracker.schedule_();
  };
  const defer = state.defer;
  if (!defer) start();
  else defer(start, abort);
  return stop;
}

export function autorun(view: (r: IReactionPublic) => unknown, options?: IAutorunOptions) {
  return watch(view, undefined, options);
}

export const reaction: <T, Immediate extends boolean = false>(
  expression: (r: IReactionPublic) => T,
  effect: (
    next: T,
    old: Immediate extends true ? T | undefined : T,
    r: IReactionPublic,
  ) => void,
  options?: IReactionOptions<T, Immediate>,
) => IReactionDisposer = watch;

export interface IWhenOptions {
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
  if (typeof effect === 'function') return watch(predicate, undefined, options, effect);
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
