import {
  type IEqualsComparer,
  type IReactionDisposer,
  type IReactionPublic,
  type Lambda,
  Reaction,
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

function watch<T>(
  read: (r: IReactionPublic) => T,
  effect: ((next: T, old: T, r: IReactionPublic) => void) | undefined,
  options: IReactionOptions<T>,
): IReactionDisposer {
  const { signal, scheduler, delay, onError } = options;
  let first = true;
  let value: T;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const r = new Reaction(options.name ?? '', schedule);
  const stop = () => {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
    r.dispose();
  };
  const dispose = Object.assign(stop, { [Symbol.dispose]: stop });
  const handle = { dispose };

  function run() {
    if (r.disposed) return;
    try {
      transaction(() => {
        const next = r.track(() => read(handle)) as T;
        if (!effect || r.disposed) return;
        const old = value;
        const changed = first
          ? options.fireImmediately
          : !untracked(() => (options.equals ?? Object.is)(old, next));
        first = false;
        value = next;
        if (changed) runInAction(() => effect(next, old, handle));
      });
    } catch (error) {
      if (onError) untracked(() => onError(error));
      else {
        stop();
        throw error;
      }
    }
  }

  function schedule() {
    if (scheduler) scheduler(run);
    else if (delay) timer = setTimeout(run, delay);
    else run();
  }

  if (!signal?.aborted) {
    signal?.addEventListener('abort', stop, { once: true });
    if (effect) run();
    else schedule();
  }
  return dispose;
}

export function autorun(view: (r: IReactionPublic) => unknown, options: IAutorunOptions = {}) {
  return watch(view, undefined, options);
}

export function reaction<T, Immediate extends boolean = false>(
  expression: (r: IReactionPublic) => T,
  effect: (
    next: T,
    old: Immediate extends true ? T | undefined : T,
    r: IReactionPublic,
  ) => void,
  options: IReactionOptions<T, Immediate> = {},
) {
  return watch(expression, effect, options);
}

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
  effect: Lambda | IWhenOptions = {},
  options: IWhenOptions = {},
): CancellablePromise<void> | IReactionDisposer {
  if (typeof effect !== 'function') {
    let cancel!: Lambda;
    const promise = new Promise<void>((resolve, reject) => {
      const dispose = when(predicate, resolve, { ...effect, onError: reject });
      cancel = () => {
        dispose();
        reject(new Error('WHEN_CANCELLED'));
      };
    });
    return Object.assign(promise, { cancel });
  }

  const { signal, timeout, onError } = options;
  let dispose: Lambda | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
    dispose?.();
  };
  const fail = (error: unknown) => {
    stop();
    if (!onError) throw error;
    onError(error);
  };
  const abort = () => fail(new Error('WHEN_ABORTED'));
  if (signal?.aborted) abort();
  else {
    signal?.addEventListener('abort', abort, { once: true });
    if (timeout != null) timer = setTimeout(() => fail(new Error('WHEN_TIMEOUT')), timeout);
    dispose = autorun(
      (r) => {
        dispose = r.dispose;
        if (predicate()) {
          stop();
          runInAction(effect);
        }
      },
      { onError: fail },
    );
  }
  return Object.assign(stop, { [Symbol.dispose]: stop });
}
