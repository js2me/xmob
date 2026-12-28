# query

`query(source)` from `@xmob/queries` returns a reactive `Query<TData, TError>`. Readers using the same client and key share cached data and in-flight work.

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

## Source and options

Pass a `QueryOptions<TData>` object or a function returning options. The function tracks observable reads. Returning `null` detaches the previous key until the inputs become available.

| Option                | Behavior                                                                                                              |
| --------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `key`                 | Required array of [JSON values](create-query-client.md#hashquerykey). Include every input that identifies the result. |
| `fn({ key, signal })` | Return data or a promise. Forward the signal to the transport for cancellation.                                       |
| `client`              | Defaults to the injected `QUERY_CLIENT`. Pass an explicit [client](create-query-client.md) outside a scope.           |
| `enabled`             | Defaults to `true`. Set to `false` to observe the cache without starting automatic loads.                             |
| `staleTime`           | Freshness in milliseconds. Default is `0` unless configured on the client.                                            |
| `gcTime`              | Retention after the final subscriber leaves. Client default is `300000` ms.                                           |

## Query result

Read `data`, `error` and `status` (`pending`, `success` or `error`). `isLoading` covers an initial pending request. `isFetching` also includes background work. `isStale` indicates whether a refresh is due.

- `refetch()` requests fresh data and returns `Promise<TData>`.
- `invalidate()` marks the exact key stale and refreshes active readers.
- `setData(valueOrUpdater)` writes a snapshot to the cache and returns the resulting value.
- `destroy()` releases this subscription. An owning injector does this on shutdown.

For paginated results use [`infiniteQuery`](infinite-query.md). For writes use [`mutation`](mutation.md).
