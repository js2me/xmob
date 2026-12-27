import { getCurrentInjector, InjectionToken, runInAction } from '@xmob/core';
import { hashKey } from './key.js';
import type {
  FetchOptions,
  FilterOptions,
  QueryClient,
  QueryClientOptions,
  QueryFilter,
  QueryKey,
  QueryOptions,
  QueryState,
  QueryUpdater,
} from './types.js';

type Timer = ReturnType<typeof setTimeout>;
type Watch = { options: QueryOptions<unknown>; notify(): void };
type Flight = {
  controller: AbortController;
  promise: Promise<unknown>;
  pinned: boolean;
  direction?: QueryState['fetchDirection'];
};

function later(fn: () => void, ms: number) {
  if (ms === Infinity) return;
  const timer = setTimeout(fn, Math.min(ms, 2147483647));
  // A cache should not keep a Node process alive.
  (timer as { unref?: () => void }).unref?.();
  return timer;
}

export function emptyState<T>(): QueryState<T, never> {
  return {
    data: undefined,
    error: null,
    status: 'pending',
    updatedAt: 0,
    isStale: true,
    isFetching: false,
  };
}

class Entry {
  state: QueryState = emptyState();
  watchers = new Set<Watch>();
  flight?: Flight;
  gc?: Timer;
  removed = false;

  constructor(
    readonly key: QueryKey,
    public gcTime: number,
  ) {}

  active() {
    for (const watch of this.watchers)
      if (watch.options.enabled !== false) return watch.options;
  }

  snapshot(staleTime: number): QueryState {
    const state = this.state;
    return {
      ...state,
      isStale: state.isStale || Date.now() - state.updatedAt >= staleTime,
      isFetching: !!this.flight,
      fetchDirection: this.flight ? this.flight.direction : state.fetchDirection,
    };
  }

  notify() {
    runInAction(() => {
      for (const watch of this.watchers) watch.notify();
    });
  }

  cancel() {
    const flight = this.flight;
    this.flight = undefined;
    flight?.controller.abort();
  }
}

export class BaseQueryClient implements QueryClient {
  #entries = new Map<string, Entry>();
  #disposed = false;
  readonly #staleTime: number;
  readonly #gcTime: number;

  constructor(options?: QueryClientOptions) {
    const defaults = options?.defaultOptions?.queries;
    this.#staleTime = defaults?.staleTime ?? 0;
    this.#gcTime = defaults?.gcTime ?? 300_000;
  }

  #entry(key: QueryKey, gcTime?: number) {
    if (this.#disposed) throw new Error('QueryClient destroyed');
    const hash = hashKey(key);
    let entry = this.#entries.get(hash);
    if (!entry) {
      entry = new Entry(JSON.parse(hash), gcTime ?? this.#gcTime);
      this.#entries.set(hash, entry);
    } else if (gcTime !== undefined) entry.gcTime = gcTime;
    clearTimeout(entry.gc);
    entry.removed = false;
    return entry;
  }

  #collect(entry: Entry) {
    clearTimeout(entry.gc);
    if (entry.watchers.size || entry.flight) return;
    const remove = () => {
      const hash = hashKey(entry.key);
      if (this.#entries.get(hash) === entry) this.#entries.delete(hash);
    };
    if (entry.removed || this.#disposed) remove();
    else entry.gc = later(remove, entry.gcTime);
  }

  getQueryState<T>(key: QueryKey, staleTime = this.#staleTime) {
    const entry = this.#entries.get(hashKey(key));
    if (entry && !entry.removed) return entry.snapshot(staleTime) as QueryState<T>;
  }

  getQueryData<T>(key: QueryKey) {
    return this.getQueryState<T>(key)?.data;
  }

  #store(entry: Entry, data: unknown) {
    entry.state = {
      data,
      error: null,
      status: 'success',
      updatedAt: Date.now(),
      isStale: false,
      isFetching: false,
    };
    entry.notify();
    this.#collect(entry);
  }

  setQueryData<T>(key: QueryKey, value: QueryUpdater<T>): T | undefined {
    const data =
      typeof value === 'function'
        ? (value as (old: T | undefined) => T | undefined)(this.getQueryData<T>(key))
        : value;
    if (data === undefined) return;
    const entry = this.#entry(key);
    // An older read must not overwrite a mutation's result.
    entry.cancel();
    this.#store(entry, data);
    return data;
  }

  #load(entry: Entry, options: FetchOptions<unknown>, pinned = false) {
    if (entry.flight) {
      if (pinned) entry.flight.pinned = true;
      return entry.flight.promise;
    }
    entry.removed = false;
    clearTimeout(entry.gc);
    const controller = new AbortController();
    const { signal } = controller;
    let resolve!: (value: unknown) => void;
    let reject!: (reason: unknown) => void;
    const transport = new Promise<unknown>((yes, no) => {
      resolve = yes;
      reject = no;
    });
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    const promise = transport.then(
      (data) => {
        signal.throwIfAborted();
        entry.flight = undefined;
        this.#store(entry, data);
        return data;
      },
      (error) => {
        signal.throwIfAborted();
        entry.flight = undefined;
        entry.state = {
          ...entry.state,
          error,
          status: 'error',
          isStale: true,
          fetchDirection: options.fetchDirection,
        };
        entry.notify();
        this.#collect(entry);
        throw error;
      },
    );
    // Publish the flight before invoking user code so reentrant reads join it.
    if (entry.state.status === 'error' && entry.state.data === undefined)
      entry.state = emptyState();
    entry.flight = { controller, promise, pinned, direction: options.fetchDirection };
    entry.notify();
    try {
      if (!signal.aborted)
        Promise.resolve(options.fn({ signal, key: entry.key })).then(resolve, reject);
    } catch (error) {
      reject(error);
    }
    return promise;
  }

  fetchQuery<T>(options: FetchOptions<T>): Promise<T> {
    const entry = this.#entry(options.key, options.gcTime);
    const state = entry.snapshot(options.staleTime ?? this.#staleTime);
    if (!state.isStale && !entry.flight) {
      this.#collect(entry);
      return Promise.resolve(state.data as T);
    }
    // Standalone prefetches have their own lifetime. A mounted view's refetch
    // should still be cancelled if the last consumer goes away.
    return this.#load(entry, options, !entry.watchers.size) as Promise<T>;
  }

  async prefetchQuery<T>(options: FetchOptions<T>) {
    await this.fetchQuery(options).catch(() => {});
  }

  subscribe<T>(options: QueryOptions<T>, listener: (state: QueryState<T>) => void) {
    const entry = this.#entry(options.key, options.gcTime);
    const staleTime = options.staleTime ?? this.#staleTime;
    let timer: Timer | undefined;
    const watch: Watch = {
      options,
      notify() {
        clearTimeout(timer);
        const state = entry.snapshot(staleTime);
        if (!state.isStale && staleTime !== Infinity)
          timer = later(watch.notify, state.updatedAt + staleTime - Date.now());
        listener(state as QueryState<T>);
      },
    };
    entry.watchers.add(watch);
    if (options.enabled !== false && !entry.flight && entry.snapshot(staleTime).isStale)
      void this.#load(entry, options).catch(() => {});
    else watch.notify();
    return () => {
      if (!entry.watchers.delete(watch)) return;
      clearTimeout(timer);
      if (!entry.active() && entry.flight && !entry.flight.pinned) {
        entry.cancel();
        entry.notify();
      }
      this.#collect(entry);
    };
  }

  #match(filter?: QueryFilter, options?: FilterOptions) {
    const predicate = typeof filter === 'function' ? filter : options?.predicate;
    const key = typeof filter === 'function' ? undefined : filter;
    const hash = key && hashKey(key);
    return [...this.#entries.values()].filter((entry) => {
      if (entry.removed) return false;
      if (key && hashKey(options?.exact ? entry.key : entry.key.slice(0, key.length)) !== hash)
        return false;
      return (
        !predicate ||
        predicate({
          key: entry.key,
          isActive: !!entry.active(),
          ...entry.snapshot(this.#staleTime),
        })
      );
    });
  }

  async #refresh(invalidate: boolean, filter?: QueryFilter, options?: FilterOptions) {
    const pending: Promise<unknown>[] = [];
    for (const entry of this.#match(filter, options)) {
      const active = entry.active();
      if (invalidate) {
        entry.state = { ...entry.state, isStale: true };
        entry.cancel();
      }
      if (active) pending.push(this.#load(entry, active));
      else if (invalidate) {
        entry.notify();
        this.#collect(entry);
      }
    }
    await Promise.allSettled(pending);
  }

  invalidateQueries(filter?: QueryFilter, options?: FilterOptions) {
    return this.#refresh(true, filter, options);
  }

  refetchQueries(filter?: QueryFilter, options?: FilterOptions) {
    return this.#refresh(false, filter, options);
  }

  async cancelQueries(filter?: QueryFilter, options?: FilterOptions) {
    for (const entry of this.#match(filter, options)) {
      if (!entry.flight) continue;
      entry.cancel();
      entry.notify();
      this.#collect(entry);
    }
  }

  removeQueries(filter?: QueryFilter, options?: FilterOptions) {
    for (const entry of this.#match(filter, options)) {
      entry.removed = true;
      entry.cancel();
      entry.state = emptyState();
      entry.notify();
      this.#collect(entry);
    }
  }

  clear() {
    this.removeQueries();
  }

  destroy() {
    if (this.#disposed) return;
    this.#disposed = true;
    this.clear();
    this.#entries.clear();
  }

  [Symbol.dispose]() {
    this.destroy();
  }
}

export function createQueryClient(options?: QueryClientOptions): QueryClient {
  return new BaseQueryClient(options);
}

export const QUERY_CLIENT = /* @__PURE__ */ new InjectionToken<QueryClient>('@xmob/queries', {
  factory: () => createQueryClient(),
});

export function resolveClient(client?: QueryClient, owner = getCurrentInjector()) {
  const resolved = client ?? owner?.get(QUERY_CLIENT);
  if (!resolved) throw new Error('Pass a query client or create the query inside an injector');
  return resolved;
}
