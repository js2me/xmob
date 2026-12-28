# infiniteQuery

`infiniteQuery(source)` from `@xmob/queries` returns an `InfiniteQuery<TPage, TPageParam, TError>`. It stores a sequence of pages and their cursors under one cache key.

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

## Options

Supply an `InfiniteQueryOptions` object or a reactive function returning options or `null`. Use the [query options](query.md#source-and-options) with a distinct key for paginated data. Put filters in the key and the cursor in `pageParam`.

- `initialPageParam` supplies the first cursor.
- `fn({ key, signal, pageParam, direction })` loads one page. Direction is `'forward'` or `'backward'`.
- `getNextPageParam(last, pages, lastParam, pageParams)` returns the next cursor. Optional `getPreviousPageParam` receives the first page and its cursor in the corresponding positions. Return `null` or `undefined` to stop.
- `maxPages` is a non-negative integer. A positive limit evicts from the opposite end. Zero or omission retains all pages.

## Result

`data` holds `InfiniteData<TPage, TPageParam>` with parallel `pages` and `pageParams` arrays. Call `fetchNextPage()` or `fetchPreviousPage()` when `hasNextPage` or `hasPreviousPage` is true. Both return a promise of the updated data.

Use `isFetchingNextPage`, `isFetchingPreviousPage`, `isFetchNextPageError` and `isFetchPreviousPageError` for directional status. `refetch()` reloads the retained window from its first cursor and publishes it once all pages succeed.
