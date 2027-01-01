# infiniteQuery

`infiniteQuery(source)` from `@xmob/queries` returns an `InfiniteQuery<TPage, TPageParam, TError>`. All pages and their cursors share one cache key.

```ts
import { createQueryClient, infiniteQuery } from '@xmob/queries';

const client = createQueryClient();
const rows = ['Ada', 'Lin', 'Sam'];
const list = infiniteQuery({
  client,
  key: ['people', 'pages'],
  initialPageParam: 0,
  fn: ({ pageParam }) => rows.slice(pageParam, pageParam + 2),
  getNextPageParam: (last, pages, offset) => (last.length === 2 ? offset + 2 : null),
});

try {
  await list.refetch();
  if (list.hasNextPage) await list.fetchNextPage();
  console.log(list.data?.pages.flat()); // ['Ada', 'Lin', 'Sam']
} finally {
  list.destroy();
  client.destroy();
}
```

The cursor is the index of the first item on a page. With `pageParam: 0` you get `Ada` and `Lin`. With `pageParam: 2` you get just `Sam`. The second page is short, so `getNextPageParam` returns `null`.

## Options

Pass `InfiniteQueryOptions` or a function that reads observable inputs and returns options or `null`. Start with the [options for `query`](query.md#source-and-options) and give paginated data its own key. Put filters in the key. Pass the cursor separately as `pageParam`.

- `initialPageParam` is the first cursor.
- `fn({ key, signal, pageParam, direction })` loads one page. `direction` tells you whether the request goes `'forward'` or `'backward'`.
- Return the next cursor from `getNextPageParam(last, pages, lastParam, pageParams)`. For backward navigation, `getPreviousPageParam` receives the first page and its cursor in place of the last. Return `null` or `undefined` when there are no more pages in that direction.
- `maxPages` accepts a non-negative integer. At the limit, adding a page drops one from the opposite end. Omit the limit or set it to zero to keep all pages.

## Load another page or refresh the list {#result}

In `data` (`InfiniteData<TPage, TPageParam>`), `pageParams[i]` is the cursor for `pages[i]`. If `hasNextPage` is `true`, call `fetchNextPage()`. For the other direction, check `hasPreviousPage` and call `fetchPreviousPage()`. Both calls return a promise of the updated data.

Check `isFetchingNextPage` and `isFetchingPreviousPage` for progress, and `isFetchNextPageError` and `isFetchPreviousPageError` for failures.

`refetch()` starts at the first cursor still in the cache. It recalculates the remaining cursors as it loads and replaces the list only after all the requested pages succeed.
