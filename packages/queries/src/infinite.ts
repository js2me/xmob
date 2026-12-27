import { getCurrentInjector } from '@xmob/core';
import { resolveClient } from './client.js';
import { QueryView, type Source } from './query.js';
import type { Query, QueryContext, QueryOptions } from './types.js';

export interface InfiniteData<T, P> {
  pages: T[];
  pageParams: P[];
}

export interface InfiniteQueryContext<P> extends QueryContext {
  pageParam: P;
  direction: 'forward' | 'backward';
}

type Cursor<T, P> = (page: T, pages: T[], param: P, params: P[]) => P | null | undefined;

export interface InfiniteQueryOptions<T, P> extends Omit<
  QueryOptions<InfiniteData<T, P>>,
  'fn' | 'fetchDirection'
> {
  initialPageParam: P;
  fn: (context: InfiniteQueryContext<P>) => T | PromiseLike<T>;
  getNextPageParam: Cursor<NoInfer<T>, NoInfer<P>>;
  getPreviousPageParam?: Cursor<NoInfer<T>, NoInfer<P>>;
  maxPages?: number;
}

export interface InfiniteQuery<T, P, E = Error> extends Query<InfiniteData<T, P>, E> {
  readonly hasNextPage: boolean;
  readonly hasPreviousPage: boolean;
  readonly isFetchingNextPage: boolean;
  readonly isFetchingPreviousPage: boolean;
  readonly isFetchNextPageError: boolean;
  readonly isFetchPreviousPageError: boolean;
  fetchNextPage(): Promise<InfiniteData<T, P>>;
  fetchPreviousPage(): Promise<InfiniteData<T, P>>;
}

type Direction = InfiniteQueryContext<unknown>['direction'];
type Options<T, P> = InfiniteQueryOptions<T, P>;

function cursor<T, P>(options: Options<T, P>, data: InfiniteData<T, P>, direction: Direction) {
  const { pages, pageParams } = data;
  const next = direction === 'forward';
  const i = next ? pages.length - 1 : 0;
  return (next ? options.getNextPageParam : options.getPreviousPageParam)?.(
    pages[i],
    pages,
    pageParams[i],
    pageParams,
  );
}

// Reload the visible window from the first retained cursor. A refresh may change
// every subsequent cursor, so only publish once the entire window is consistent.
async function refresh<T, P>(
  options: Options<T, P>,
  context: QueryContext,
  previous?: InfiniteData<T, P>,
) {
  const result: InfiniteData<T, P> = { pages: [], pageParams: [] };
  const count = Math.min(previous?.pages.length || 1, options.maxPages || Infinity);
  let pageParam = previous?.pageParams.length
    ? previous.pageParams[0]
    : options.initialPageParam;
  for (let i = 0; i < count; i++) {
    if (i) {
      const next = cursor(options, result, 'forward');
      if (next == null) break;
      pageParam = next;
    }
    context.signal.throwIfAborted();
    result.pages.push(await options.fn({ ...context, pageParam, direction: 'forward' }));
    result.pageParams.push(pageParam);
  }
  return result;
}

class InfiniteView<T, P, E>
  extends QueryView<InfiniteData<T, P>, E>
  implements InfiniteQuery<T, P, E>
{
  constructor(
    source: Source<InfiniteData<T, P>>,
    private config: () => Options<T, P>,
  ) {
    super(source);
  }

  private async fetchPage(direction: Direction) {
    const {
      client,
      options: { key, gcTime },
    } = this.current();
    const data = this.data;
    if (!data?.pages.length) return this.refetch();
    const options = this.config();
    const pageParam = cursor(options, data, direction);
    if (pageParam == null) return data;

    return client.fetchQuery({
      key,
      gcTime,
      staleTime: 0,
      fetchDirection: direction,
      async fn(context) {
        const page = await options.fn({ ...context, pageParam, direction });
        const add = <V>(items: V[], value: V) =>
          direction === 'forward'
            ? [...items, value].slice(-(options.maxPages || Infinity))
            : [value, ...items].slice(0, options.maxPages || Infinity);
        return { pages: add(data.pages, page), pageParams: add(data.pageParams, pageParam) };
      },
    });
  }

  fetchNextPage = () => this.fetchPage('forward');
  fetchPreviousPage = () => this.fetchPage('backward');

  get hasNextPage() {
    const data = this.data;
    return !!data?.pages.length && cursor(this.config(), data, 'forward') != null;
  }
  get hasPreviousPage() {
    const data = this.data;
    return !!data?.pages.length && cursor(this.config(), data, 'backward') != null;
  }
  get isFetchingNextPage() {
    return this.isFetching && this.fetchDirection === 'forward';
  }
  get isFetchingPreviousPage() {
    return this.isFetching && this.fetchDirection === 'backward';
  }
  get isFetchNextPageError() {
    return this.isError && !this.isFetching && this.fetchDirection === 'forward';
  }
  get isFetchPreviousPageError() {
    return this.isError && !this.isFetching && this.fetchDirection === 'backward';
  }
}

export function infiniteQuery<T, P, E = Error>(
  source: Options<T, P> | (() => Options<T, P> | null),
): InfiniteQuery<T, P, E> {
  const owner = getCurrentInjector();
  let current: Options<T, P>;
  function bind(options: Options<T, P>): QueryOptions<InfiniteData<T, P>> {
    if (
      options.maxPages != null &&
      (!Number.isInteger(options.maxPages) || options.maxPages < 0)
    )
      throw new RangeError('maxPages must be a non-negative integer');
    current = options;
    const client = resolveClient(options.client, owner);
    return {
      ...options,
      client,
      fn: (ctx) => refresh(options, ctx, client.getQueryData(ctx.key)),
    };
  }

  return new InfiniteView<T, P, E>(
    typeof source === 'function'
      ? () => {
          const options = source();
          return options && bind(options);
        }
      : bind(source),
    () => current,
  );
}
