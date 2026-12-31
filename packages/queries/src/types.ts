export type QueryKey = readonly unknown[];
export type QueryStatus = 'pending' | 'success' | 'error';

export interface QueryDefaults {
  /** Milliseconds until a successful response becomes stale. Default 0.
   * [**documentation**](https://js2me.github.io/xmob/api/create-query-client.html#options-and-lifetime)
   */
  staleTime?: number;
  /** Milliseconds to retain a cache entry without subscribers. Default 300000.
   * [**documentation**](https://js2me.github.io/xmob/api/create-query-client.html#options-and-lifetime)
   */
  gcTime?: number;
}

export interface QueryClientOptions {
  defaultOptions?: { queries?: QueryDefaults };
}

export interface QueryContext {
  readonly key: QueryKey;
  readonly signal: AbortSignal;
}

export interface FetchOptions<T> extends QueryDefaults {
  key: QueryKey;
  fn: (context: QueryContext) => T | PromiseLike<T>;
  /** Present only when appending or prepending a page.
   * [**documentation**](https://js2me.github.io/xmob/api/infinite-query.html#options)
   */
  fetchDirection?: 'forward' | 'backward';
}

export interface QueryOptions<T> extends FetchOptions<T> {
  client?: QueryClient;
  enabled?: boolean;
}

export interface QueryState<T = unknown, E = unknown> {
  readonly data: T | undefined;
  readonly error: E | null;
  readonly status: QueryStatus;
  readonly isFetching: boolean;
  readonly fetchDirection?: FetchOptions<T>['fetchDirection'];
  readonly isStale: boolean;
  readonly updatedAt: number;
}

export type QueryUpdater<T> = T | ((previous: T | undefined) => T | undefined);

export interface Query<T, E = Error> extends QueryState<T, E> {
  readonly isPending: boolean;
  readonly isLoading: boolean;
  readonly isSuccess: boolean;
  readonly isError: boolean;
  refetch(): Promise<T>;
  invalidate(): Promise<void>;
  setData(value: QueryUpdater<T>): T | undefined;
  destroy(): void;
}

export type QueryPredicate = (
  entry: QueryState & {
    readonly key: QueryKey;
    readonly isActive: boolean;
  },
) => boolean;

export type QueryFilter = QueryKey | QueryPredicate;
export interface FilterOptions {
  exact?: boolean;
  predicate?: QueryPredicate;
}

export interface QueryClient {
  getQueryData<T = unknown>(key: QueryKey): T | undefined;
  getQueryState<T = unknown>(key: QueryKey, staleTime?: number): QueryState<T> | undefined;
  setQueryData<T>(key: QueryKey, value: QueryUpdater<T>): T | undefined;
  fetchQuery<T>(options: FetchOptions<T>): Promise<T>;
  prefetchQuery<T>(options: FetchOptions<T>): Promise<void>;
  /** Emit the current snapshot synchronously. Return a function to release the subscription.
   * [**documentation**](https://js2me.github.io/xmob/api/create-query-client.html#cache-methods)
   */
  subscribe<T>(options: QueryOptions<T>, listener: (state: QueryState<T>) => void): () => void;
  invalidateQueries(filter?: QueryFilter, options?: FilterOptions): Promise<void>;
  refetchQueries(filter?: QueryFilter, options?: FilterOptions): Promise<void>;
  cancelQueries(filter?: QueryFilter, options?: FilterOptions): Promise<void>;
  removeQueries(filter?: QueryFilter, options?: FilterOptions): void;
  clear(): void;
  destroy(): void;
}
