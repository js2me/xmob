import { autorun, getCurrentInjector, runInAction } from '@xmob/core';
import { signal } from '@xmob/core/internal';
import { emptyState, resolveClient } from './client.js';
import { hashKey } from './key.js';
import type { Query, QueryClient, QueryOptions, QueryState, QueryUpdater } from './types.js';

export type Source<T> = QueryOptions<T> | (() => QueryOptions<T> | null);
type Binding<T> = {
  hash: string;
  options: QueryOptions<T>;
  client: QueryClient;
};

export function query<T, E = Error>(source: Source<T>): Query<T, E> {
  return new QueryView<T, E>(source);
}

export class QueryView<T, E> implements Query<T, E> {
  private readonly owner = getCurrentInjector();
  private readonly snapshot = signal<QueryState<T> | undefined>(undefined);
  private binding?: Binding<T>;
  private release?: () => void;
  private stop: () => void;
  private activate?: () => void;
  private closed = false;

  constructor(private source: Source<T>) {
    // Class fields precede parameter properties and makeAutoObservable. Wait for
    // the first read or end of construction. UI subscriptions already wait for commit.
    let constructing = true;
    const unsubscribe = autorun(
      () => {
        if (constructing && typeof source === 'function') {
          const ready = signal(false);
          ready.get();
          this.activate = () => {
            this.activate = undefined;
            runInAction(() => ready.set(true));
          };
          queueMicrotask(() => this.activate?.());
          return;
        }
        let next: Binding<T> | undefined;
        try {
          next = this.read();
        } catch (error) {
          if (constructing) throw error;
          // A reactive input may become valid again. Release the previous key
          // without tearing down tracking or throwing from the startup microtask.
          runInAction(() =>
            this.bind(undefined, { ...emptyState<T>(), status: 'error', error }),
          );
          return;
        }
        runInAction(() => this.bind(next));
      },
      { manualCleanup: true },
    );
    constructing = false;
    const unregister = this.owner?.onDestroy(() => this.destroy());
    this.stop = () => {
      unregister?.();
      unsubscribe();
    };
  }

  private read(): Binding<T> | undefined {
    const options = typeof this.source === 'function' ? this.source() : this.source;
    if (!options) return;
    const hash = hashKey(options.key);
    const client = resolveClient(options.client, this.owner);
    return { hash, client, options: { ...options, key: JSON.parse(hash) } };
  }

  private bind(next: Binding<T> | undefined, fallback?: QueryState<T>) {
    const previous = this.binding;
    if (
      next &&
      previous &&
      next.client === previous.client &&
      next.hash === previous.hash &&
      next.options.enabled === previous.options.enabled &&
      next.options.staleTime === previous.options.staleTime &&
      next.options.gcTime === previous.options.gcTime
    ) {
      previous.options.fn = next.options.fn;
      return;
    }
    this.release?.();
    this.release = undefined;
    this.binding = next;
    if (next) {
      this.release = next.client.subscribe(next.options, (state) =>
        runInAction(() => this.snapshot.set(state)),
      );
    } else this.snapshot.set(fallback ?? emptyState());
  }

  protected current() {
    if (this.closed) throw new Error('Query destroyed');
    this.activate?.();
    const current = this.binding ?? this.read();
    if (!current) throw new Error('Query has no key');
    return current;
  }

  protected get state() {
    this.activate?.();
    const state = this.snapshot.get();
    if (state) return state;
    // Server and speculative renders may inspect the cache without subscribing.
    const next = !this.closed && this.read();
    return (
      (next && next.client.getQueryState<T>(next.options.key, next.options.staleTime)) ||
      emptyState<T>()
    );
  }

  get data() {
    return this.state.data;
  }
  get error() {
    return this.state.error as E | null;
  }
  get status() {
    return this.state.status;
  }
  get isPending() {
    return this.status === 'pending';
  }
  get isSuccess() {
    return this.status === 'success';
  }
  get isError() {
    return this.status === 'error';
  }
  get isLoading() {
    return this.isPending && this.isFetching;
  }
  get isFetching() {
    return this.state.isFetching;
  }
  get fetchDirection() {
    return this.state.fetchDirection;
  }
  get isStale() {
    return this.state.isStale;
  }
  get updatedAt() {
    return this.state.updatedAt;
  }

  refetch = async () => {
    const { client, options } = this.current();
    return client.fetchQuery({ ...options, staleTime: 0 });
  };

  invalidate = async () => {
    const { client, options } = this.current();
    await client.invalidateQueries(options.key, { exact: true });
  };

  setData = (value: QueryUpdater<T>) => {
    const { client, options } = this.current();
    return client.setQueryData(options.key, value);
  };

  destroy = () => {
    if (this.closed) return;
    this.closed = true;
    this.activate = undefined;
    this.stop();
    this.release?.();
    this.release = this.binding = undefined;
  };
}
