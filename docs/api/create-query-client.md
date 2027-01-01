# createQueryClient

`createQueryClient(options?)` from `@xmob/queries` returns a `QueryClient`. Give [queries](query.md), [paginated lists](infinite-query.md) and [mutations](mutation.md) the same client when a write in one place should update cached data elsewhere.

```ts
import { createQueryClient } from '@xmob/queries';

const client = createQueryClient({
  defaultOptions: { queries: { staleTime: 30_000, gcTime: 300_000 } },
});

const key = ['project', 42];
client.setQueryData(key, 'Draft');
console.log(client.getQueryData<string>(key)); // Draft
await client.invalidateQueries(['project']);
console.log(client.getQueryState(key)?.isStale); // true
client.destroy();
```

Here `invalidateQueries(['project'])` marks project `42` as stale. With no active subscribers, the client keeps `Draft` in the cache without refetching.

## How long data stays in the cache {#options-and-lifetime}

In `defaultOptions.queries`, `staleTime` controls how long data stays fresh (default `0` ms). `gcTime` controls how long an unused entry stays in memory (default `300_000` ms). A query can override either setting.

In DI, the first request for `QUERY_CLIENT` creates one client per root. Override that token to [keep caches separate](/queries.md#choose-the-cache-lifetime). When you create a standalone client, call `destroy()` after its last consumer finishes. You can extend `BaseQueryClient` to customize the client.

## Read and change cached data {#cache-methods}

- Read the data with `getQueryData(key)` or the full state with `getQueryState(key)`. Both return `undefined` for an unknown key.
- `setQueryData(key, valueOrUpdater)` saves a value or applies an update function and returns the resulting data.
- `fetchQuery(options)` returns a promise. It reuses fresh data when available and otherwise waits for the request.
- `prefetchQuery(options)` loads data ahead of time. It returns `Promise<void>` and ignores request failures.
- `subscribe(options, listener)` sends the current state immediately and reports subsequent changes. Call the returned function to unsubscribe.
- `clear()` empties the cache. Use `destroy()` when you’re done with the client itself.

[`invalidateQueries`, `refetchQueries`, `cancelQueries` and `removeQueries`](/queries.md#work-with-cached-entries) accept a key prefix or a predicate. To match a single key, pass `{ exact: true }`. Invalidation marks matches stale and refetches active entries that have loading enabled.

## hashQueryKey

`hashQueryKey(key): string` converts a key to the stable JSON string the cache uses for lookup. Supply an array of JSON values. Reordering properties in an object keeps the key the same. Reordering array items changes it. Leave passwords and access tokens out of keys.
