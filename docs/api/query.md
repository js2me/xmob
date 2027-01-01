# query

`query(source)` from `@xmob/queries` returns a reactive `Query<TData, TError>`. Two components using the same client and key share one cache entry. If a request is already running, both can wait for that request.

```ts
import { createQueryClient, query } from '@xmob/queries';

const client = createQueryClient();
const project = query({
  client,
  key: ['project', 42],
  fn: async () => ({ title: 'Docs' }),
  enabled: false,
});

try {
  await project.refetch();
  console.log(project.data?.title); // Docs
} finally {
  project.destroy();
  client.destroy();
}
```

With `enabled: false`, the query waits for a manual request. After `await project.refetch()`, `project.data` contains `{ title: 'Docs' }`.

## Configure a query {#source-and-options}

Pass `QueryOptions<TData>` or a function that returns them. xmob tracks observable reads in the function and updates the options when the inputs change. Return `null` to unsubscribe from the previous key while a required input is missing.

| Option                | Behavior                                                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `key`                 | A required array of [JSON values](create-query-client.md#hashquerykey). Include every input that can change the result. |
| `fn({ key, signal })` | Returns data or a promise. Pass `signal` to your HTTP client so it can cancel the request.                              |
| `client`              | Uses `QUERY_CLIENT` from the injector by default. Outside DI, pass a [client](create-query-client.md) explicitly.       |
| `enabled`             | Defaults to `true`. Set to `false` to watch the cache without loading automatically.                                    |
| `staleTime`           | How long data stays fresh, in milliseconds. The client defaults to `0`.                                                 |
| `gcTime`              | How long to keep an unused entry after the last subscriber leaves. The default is five minutes (`300_000` ms).          |

## Read and refresh the result {#query-result}

Read `data`, `error` and `status` (`pending`, `success` or `error`). Use `isLoading` for the first load and `isFetching` for any request in progress, including a background refresh. `isStale` tells you when the data is due for a refresh.

- `refetch()` asks for fresh data and returns `Promise<TData>`.
- `invalidate()` marks this key stale and refreshes it for active, enabled subscribers.
- `setData(valueOrUpdater)` writes a value or applies an update function to the cache and returns the result. If the updater returns `undefined`, the cache stays unchanged.
- `destroy()` unsubscribes this query. If you created it in an injector, the injector calls `destroy()` when it shuts down.

To load more pages, see [`infiniteQuery`](infinite-query.md). To save changes, see [`mutation`](mutation.md).
