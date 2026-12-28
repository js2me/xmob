# createQueryClient

`createQueryClient(options?)` from `@xmob/queries` returns a `QueryClient`. Share it across [queries](query.md), [infinite queries](infinite-query.md) and [mutations](mutation.md) that should see the same cache.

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

## Options and lifetime

`defaultOptions.queries` sets `staleTime` (default `0` ms) and `gcTime` (default `300000` ms). Individual queries can override these defaults.

In an injector, `QUERY_CLIENT` supplies a lazy client per root. Override the token for [isolated caches](/queries.md#choose-the-cache-lifetime). Destroy a standalone client when its consumers are done. Extend `BaseQueryClient` to customize the implementation.

## Cache methods

- `getQueryData(key)` and `getQueryState(key)` return cached data or state, or `undefined` for an unknown key.
- `setQueryData(key, valueOrUpdater)` writes and returns the resulting data.
- `fetchQuery(options)` returns a promise for fresh cached data or the request result.
- `prefetchQuery(options)` warms the cache and absorbs request failures. It returns `Promise<void>`.
- `subscribe(options, listener)` delivers state synchronously and returns an unsubscribe function.
- `clear()` empties the cache. `destroy()` closes the entire client.

[`invalidateQueries`, `refetchQueries`, `cancelQueries` and `removeQueries`](/queries.md#work-with-cached-entries) accept a key prefix or predicate. Pass `{ exact: true }` for a single key. Invalidation marks matches stale and reloads active, enabled entries.

## hashQueryKey

`hashQueryKey(key): string` returns the stable JSON key used by the client. Use an array of JSON values. Object property order is ignored and array order matters. Keep credentials out of keys.
