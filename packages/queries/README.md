# @xmob/queries

Reactive queries and mutations for [xmob](https://github.com/js2me/xmob). A client shares cached results and in-flight requests across consumers with the same key.

```sh
npm install @xmob/core @xmob/queries
```

Install `@xmob/queries` and `@xmob/core` together. Pass the same client to a query and its mutation so the mutation can refresh the cached result.

```ts
import { createQueryClient, query, mutation } from '@xmob/queries';

const client = createQueryClient();
const names = ['Ada'];
const list = query({ client, key: ['names'], fn: async () => [...names] });
const add = mutation(async (name: string) => names.push(name), {
  client,
  onSuccess: () => client.invalidateQueries(['names']),
});

try {
  await add.mutate('Lin');
  console.log(list.data); // ['Ada', 'Lin']
} finally {
  list.destroy();
  add.destroy();
  client.destroy();
}
```

The mutation waits for `onSuccess` to finish. Returning `client.invalidateQueries(['names'])` makes `await add.mutate('Lin')` wait for the active list to reload. If you already have the updated list, use `client.setQueryData(['names'], updatedNames)` to update subscribers immediately.

In an xmob model, omit `client` to use the nearest `QUERY_CLIENT` provider. The root injector creates a client on demand. The model's scope disposes its subscriptions automatically. React and Solid can read the same query state in JSX.

Use [`infiniteQuery`](https://github.com/js2me/xmob/blob/main/docs/queries.md#load-pages) to cache a list of pages under one key. Supply `initialPageParam`, `fn` and `getNextPageParam`, then call `fetchNextPage()` while `hasNextPage` is true.

See [queries and mutations](https://github.com/js2me/xmob/blob/main/docs/queries.md) for reactive keys, client overrides, server rendering and cancellation. Add [`@xmob/queries-api`](https://github.com/js2me/xmob/blob/main/docs/queries-api.md) to generate typed HTTP endpoints from OpenAPI.
