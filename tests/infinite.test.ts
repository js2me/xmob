import { createInjector, observable } from '@xmob/core';
import {
  createQueryClient,
  infiniteQuery,
  QUERY_CLIENT,
  type InfiniteData,
} from '@xmob/queries';
import { expect, expectTypeOf, onTestFinished, test, vi } from 'vitest';

test('infinite queries share one flight and a bounded bidirectional window per key', async () => {
  const client = createQueryClient();
  onTestFinished(() => client.destroy());
  const read = vi.fn((page: number) => [String(page)]);
  const make = () =>
    infiniteQuery({
      client,
      key: ['list'],
      initialPageParam: 0,
      maxPages: 2,
      staleTime: Infinity,
      fn: ({ pageParam }) => read(pageParam),
      getNextPageParam: (_page, _pages, cursor) => (cursor < 2 ? cursor + 1 : null),
      getPreviousPageParam: (_page, _pages, cursor) => (cursor > 0 ? cursor - 1 : undefined),
    });
  const a = make(),
    b = make();
  expectTypeOf(a.data).toEqualTypeOf<InfiniteData<string[], number> | undefined>();
  await a.refetch();
  expect(b.hasNextPage).toBe(true);
  expect(a.hasPreviousPage).toBe(false);
  const both = [a.fetchNextPage(), b.fetchNextPage()];
  expect(b.isFetchingNextPage).toBe(true);
  await Promise.all(both);
  await b.fetchNextPage();
  expect(a.hasNextPage).toBe(false);
  expect(a.hasPreviousPage).toBe(true);
  expect(await a.fetchNextPage()).toBe(b.data);
  expect(a.data).toEqual({ pages: [['1'], ['2']], pageParams: [1, 2] });
  const before = b.fetchPreviousPage();
  expect(a.isFetchingPreviousPage).toBe(true);
  await before;
  expect(client.getQueryData(['list'])).toEqual({ pages: [['0'], ['1']], pageParams: [0, 1] });
  expect(read.mock.calls.flat()).toEqual([0, 1, 2, 0]);
  a.destroy();
  b.destroy();
});

test('a failed page is retryable and invalidation follows new cursors without partial results', async () => {
  const root = createInjector();
  onTestFinished(() => root.destroy());
  let step = 1;
  let fail = true;
  const pages = root.run(() =>
    infiniteQuery({
      key: ['pages'],
      initialPageParam: 0,
      fn({ pageParam }) {
        if (fail && pageParam) throw new Error('offline');
        return { next: pageParam + step };
      },
      getNextPageParam: (last) => last.next,
    }),
  );
  await pages.refetch();
  await expect(pages.fetchNextPage()).rejects.toThrow('offline');
  expect(pages.isFetchNextPageError).toBe(true);
  expect(pages.data?.pageParams).toEqual([0]);
  fail = false;
  await pages.fetchNextPage();
  expect(pages.isFetchNextPageError).toBe(false);
  const before = pages.data;
  step = 5;
  const refreshed = root.get(QUERY_CLIENT).invalidateQueries(['pages']);
  expect(pages.data).toBe(before);
  await refreshed;
  expect(pages.data).toEqual({ pages: [{ next: 5 }, { next: 10 }], pageParams: [0, 5] });
});

test('changing reactive filters and destroying a scope cancel pending page loads', async () => {
  const root = createInjector();
  onTestFinished(() => root.destroy());
  const filter = observable.box<string | null>('a');
  const signals: AbortSignal[] = [];
  const view = root.run(() =>
    infiniteQuery(() => {
      const id = filter.get();
      return id
        ? {
            key: ['users', id],
            initialPageParam: 0,
            fn: ({ pageParam, signal }) => {
              signals.push(signal);
              return pageParam ? new Promise<string>(() => {}) : id;
            },
            getNextPageParam: () => 1,
          }
        : null;
    }),
  );
  await view.refetch();
  const pending = view.fetchNextPage();
  filter.set('b');
  expect(signals[1].aborted).toBe(true);
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  await view.refetch();
  expect(view.data?.pages).toEqual(['b']);
  filter.set(null);
  expect(view.data).toBeUndefined();
  expect(view.hasNextPage).toBe(false);
  filter.set('c');
  await view.refetch();
  const last = view.fetchNextPage();
  root.destroy();
  expect(signals.at(-1)?.aborted).toBe(true);
  await expect(last).rejects.toMatchObject({ name: 'AbortError' });
  await expect(view.fetchPreviousPage()).rejects.toThrow('destroyed');
});

test('explicit cancellation restores page state and leaves the retained window usable', async () => {
  const app = createInjector();
  onTestFinished(() => app.destroy());
  const pages = app.run(() =>
    infiniteQuery({
      key: ['feed'],
      initialPageParam: 2,
      enabled: false,
      fn: ({ pageParam }) => (pageParam < 2 ? new Promise<number>(() => {}) : pageParam),
      getNextPageParam: (last) => last + 1,
      getPreviousPageParam: (first) => first - 1,
    }),
  );
  await pages.refetch();
  const pending = pages.fetchPreviousPage();
  expect(pages.fetchDirection).toBe('backward');
  await app.get(QUERY_CLIENT).cancelQueries(['feed']);
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(pages.fetchDirection).toBeUndefined();
  expect(pages.isFetchPreviousPageError).toBe(false);
  expect(pages.data?.pages).toEqual([2]);
  await pages.fetchNextPage();
  expect(pages.data?.pages).toEqual([2, 3]);
});
