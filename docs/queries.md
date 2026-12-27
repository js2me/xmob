# Queries and mutations

Use `@xmob/queries` to share a request and its result across models. Each `QueryClient` owns a cache. Two views reading the same key through the same client share an in-flight request.

```sh
npm install @xmob/core @xmob/queries
```

## Load a project

In a [component model](models.md), `query` and `mutation` get the client from the nearest injector. The root creates a client on first use. To share data between separate component trees, give them the same [parent injector](models.md#component-options). Both React and Solid track reads in JSX with the [Vite plugin](vite.md).

```tsx
import { component } from '@xmob/core';
import { query, mutation } from '@xmob/queries';

type Project = { id: number; name: string; archived: boolean };

async function request(id: number, init: RequestInit): Promise<Project> {
  const response = await fetch(`/api/projects/${id}`, init);
  if (!response.ok) throw new Error(response.statusText);
  return response.json();
}

class ProjectModel {
  constructor(readonly props: { id: number }) {}

  project = query(() => {
    const { id } = this.props;
    return {
      key: ['project', id],
      fn: ({ signal }) => request(id, { signal }),
      staleTime: 30_000,
    };
  });

  archive = mutation(
    (id: number, { signal }) =>
      request(id, {
        signal,
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ archived: true }),
      }),
    {
      onSuccess(project, id, { client }) {
        client.setQueryData(['project', id], project);
        return client.invalidateQueries(['projects']);
      },
    },
  );
}

export const ProjectCard = component(ProjectModel, ({ project, archive }) => (
  <section>
    <h2>{project.data?.name}</h2>
    {project.isLoading && <p>Loading…</p>}
    {project.isError && <p>Could not load the project.</p>}
    <button
      disabled={!project.data || project.data.archived || archive.isPending}
      onClick={() => {
        const item = project.data;
        if (item) archive.mutate(item.id).catch(console.error);
      }}
    >
      Archive
    </button>
    {archive.isError && <p>Could not archive the project.</p>}
  </section>
));
```

Render `<ProjectCard id={42} />`. Changing `id` switches the subscription to a different key. The mutation writes to the ID passed to `mutate`, so switching projects while a save is in flight keeps the results separate. Use an array of JSON values for the key. Object property order is ignored. Include every input that identifies a result, such as the account ID, project ID and filters. Keep credentials out of keys.

## Control loading

- Pass a plain options object for a fixed key, or a function for reactive options. Return `null` while a required input is missing. Set `enabled: false` to pause automatic loading for a known key.
- Forward `signal` to the transport. When the last subscriber leaves, the client can abort the request. A late response from a cancelled request cannot overwrite a newer result.
- `staleTime` controls how long data stays fresh in milliseconds. The default is `0`. `gcTime` controls how long the client retains an unused entry, by default `300_000` ms.
- `isLoading` covers the initial load. `isFetching` also covers background refreshes. Use `refetch()` to request fresh data and `invalidate()` to mark the current key stale.
- Use `setData(next)` or `setData(previous => next)` to replace a cached snapshot. Keep editable drafts in [observable fields](stores.md).

`mutate(variables)` returns a promise. Handle rejection even when you also show `error` in the view. Each call has its own promise and callbacks (`onSuccess`, `onError`, `onSettled`). With overlapping writes, `data` and `error` describe the latest call and `isPending` stays true until all calls finish. Use `reset()` to clear the displayed result. Destroying the mutation aborts its signal. A request that already reached the server may still take effect.

## Load pages

Use `infiniteQuery` when a list grows page by page. Keep filters in the key and the cursor in `pageParam`. A regular query and an infinite query need different keys because they store different shapes.

```ts
import { createQueryClient, infiniteQuery } from '@xmob/queries';

const client = createQueryClient();
const list = infiniteQuery({
  client,
  key: ['users', 'pages'],
  initialPageParam: 0,
  maxPages: 3,
  async fn({ pageParam, signal }): Promise<string[]> {
    const response = await fetch('/users?offset=' + pageParam, { signal });
    if (!response.ok) throw new Error(response.statusText);
    return response.json();
  },
  getNextPageParam: (last, _, offset) => (last.length ? offset + last.length : null),
  getPreviousPageParam: (_, __, offset) => (offset > 0 ? Math.max(0, offset - 20) : null),
});

try {
  await list.refetch();
  if (list.hasNextPage) await list.fetchNextPage();
  console.log(list.data?.pages.flat());
} finally {
  list.destroy();
  client.destroy();
}
```

The cache stores `{ pages, pageParams }`. Return `null` or `undefined` to stop in either direction. Use `hasPreviousPage` and `fetchPreviousPage()` to go back. Each direction has its own loading and error flags, such as `isFetchingNextPage` and `isFetchNextPageError`.

With `maxPages`, loading a new page drops the oldest page at the opposite end. Omit the limit or set it to zero to retain every page. Refetching starts at the first retained cursor, follows updated cursors and replaces the window only after the full refresh succeeds. Concurrent loads for a key share a request.

For an OpenAPI backend, [generate typed endpoints](queries-api.md) and call `.toInfiniteQuery()` to reuse this behavior.

## Use an explicit client

Outside an injector, pass the same `client` to both factories. An explicit client also takes precedence inside a model. The following example uses a local list so you can run it without a server.

```ts
import { createQueryClient, mutation, query } from '@xmob/queries';

const client = createQueryClient({
  defaultOptions: { queries: { staleTime: 30_000, gcTime: 300_000 } },
});
const names = ['Ada'];
const users = query({ client, key: ['users'], fn: async () => [...names] });
const add = mutation(async (name: string) => names.push(name), {
  client,
  onSuccess: () => client.invalidateQueries(['users']),
});

try {
  await add.mutate('Lin');
  console.log(users.data); // ['Ada', 'Lin']
} finally {
  add.destroy();
  users.destroy();
  client.destroy();
}
```

## Work with cached entries

Use `getQueryData(key)` for a snapshot and `getQueryState(key)` for request state. Use `fetchQuery({ key, fn })` to obtain data or `prefetchQuery({ key, fn })` to warm the cache.

Group operations accept a key prefix, a predicate, or a prefix with additional options.

```ts
import type { QueryClient } from '@xmob/queries';

async function refresh(client: QueryClient, accountId: string) {
  await client.invalidateQueries(['projects', accountId]);
  await client.refetchQueries(['profile', accountId], { exact: true });
  await client.cancelQueries(({ key }) => key[0] === 'search');
  client.removeQueries(['drafts'], { predicate: ({ key }) => key[1] === accountId });
}
```

Invalidation marks all matching entries stale and reloads active queries. `refetchQueries` only refreshes entries with an active, enabled query. Use `clear()` to empty the entire cache.

## Choose the cache lifetime

A model releases its queries and mutations on unmount. The shared cache belongs to the injector that provides `QUERY_CLIENT`. Override the token in a child injector to isolate the cache for a [module](modules.md) or a test.

```ts
import { createInjector } from '@xmob/core';
import { createQueryClient, QUERY_CLIENT } from '@xmob/queries';

const root = createInjector();
const panel = root.createChild([
  { provide: QUERY_CLIENT, useFactory: () => createQueryClient() },
]);
const client = panel.get(QUERY_CLIENT);
client.setQueryData(['project', 42], { id: 42, name: 'Demo', archived: false });
panel.destroy();
root.destroy();
```

When two bundles include separate copies of `@xmob/queries`, their `QUERY_CLIENT` tokens have different identities. Pass the host client to the remote and register it with the remote’s own `{ provide: QUERY_CLIENT, useValue: hostClient }`. A shared copy of the package inherits the host provider directly.

For [server rendering](ssr.md), create one root per request and populate its client before rendering. Seed the browser client with the same data before hydration. A component can read cached data during rendering. Automatic requests start after mount. When passing a client with `useValue`, its caller owns cleanup.

To customize the cache, extend `BaseQueryClient` or implement the `QueryClient` interface. A custom client's `subscribe(options, listener)` must deliver the current state synchronously, report changes and return an unsubscribe function.
