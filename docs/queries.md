# Queries and mutations

In `@xmob/queries`, queries with the same key and `QueryClient` share one cache entry and any request in progress. Each client has its own cache.

```sh
npm install @xmob/core @xmob/queries
```

## Queries and mutations in a component model {#load-a-project}

In a [component model](models.md), `query` and `mutation` use the nearest client. The root supplies one by default. To share cached data across component trees, give them the same [parent injector](models.md#component-options). In both React and Solid, enable the [Vite plugin](vite.md) to track JSX reads.

In this example, `ProjectCard` loads a project by `props.id`. Click **Archive** to send a `PATCH` request. The mutation updates the card with the server response and refreshes open project lists.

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

In `onSuccess`, build the key `['project', id]` with the `id` passed to `mutate`. By the time the response arrives, `props.id` may point to a different project.

Use an array of JSON values as the key. Include every input that affects the result. Object field order doesn’t matter. Keep credentials out of keys.

## Loading and refreshing data {#control-loading}

- For a fixed key, pass options as an object. When the key depends on props, pass a function. Return `null` until you have all the inputs, or set `enabled: false` to pause loading for a key you already know.
- Pass `signal` to `fetch`. The client can cancel the request when the last subscriber leaves. If a cancelled request finishes late, its response won’t overwrite the new data.
- `staleTime` sets how long data stays fresh in milliseconds. It defaults to `0`. This example uses 30 seconds. The default `gcTime` keeps entries without subscribers for `300_000` milliseconds (five minutes).
- Use `isLoading` for the initial loading screen and `isFetching` for a refresh indicator that also covers background requests. `refetch()` asks for new data and `invalidate()` marks the current entry stale.
- Replace cached data with `setData(next)` or `setData(previous => next)`. Store unsaved edits in [observable fields](stores.md).

**What if two saves overlap?** Each `mutate(variables)` call gets its own promise and its own `onSuccess`, `onError` and `onSettled` callbacks. Handle promise rejections even if the UI shows `error`. The displayed `data` and `error` describe the latest call, while `isPending` stays true until all calls finish. `reset()` clears the displayed result.

Calling `destroy()` on a mutation aborts its signal. The server may already have applied the change.

## Load a list one page at a time {#load-pages}

`infiniteQuery` adds pages to an existing list. The key identifies the list and its filters. `pageParam` identifies the page to fetch. Give a paginated list its own key, since it stores a different result shape from a regular query.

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

The first page starts at offset `0`. To get the next offset, `getNextPageParam` adds the number of rows received. It returns `null` for an empty page.

Each page `data.pages[i]` has a matching cursor `data.pageParams[i]`. To stop moving in either direction, return `null` or `undefined` from the corresponding cursor function. Check `hasPreviousPage` before calling `fetchPreviousPage()`. Each direction has its own status flags, such as `isFetchingNextPage` and `isFetchNextPageError`.

With `maxPages: 3`, fetching page four drops page one. Loading page one again drops page four. Omit `maxPages` or set it to zero to keep them all.

A refresh starts at the first retained cursor and follows the new cursors from there. The old pages stay visible until the entire refresh succeeds. Concurrent loads for the same key share a request.

If your server has an OpenAPI spec, you can [generate the client](queries-api.md) and use `.toInfiniteQuery()` on the endpoint.

## Run queries without an injector {#use-an-explicit-client}

Pass `client` directly to `query` and `mutation`. An explicit client takes priority even inside a model. This example runs without a server.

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

Here `add.mutate('Lin')` adds a name to the local array. After `invalidateQueries` refreshes the list, `users.data` contains both names.

## Read and update the cache {#work-with-cached-entries}

`getQueryData(key)` reads the cached result. `getQueryState(key)` also tells you about the request. To load data for immediate use, call `fetchQuery({ key, fn })`. To get it ready for the next screen, call `prefetchQuery({ key, fn })`.

To change several entries at once, select them by key prefix, a predicate or both. Use `exact: true` for a single key.

```ts
import type { QueryClient } from '@xmob/queries';

async function refresh(client: QueryClient, accountId: string) {
  await client.invalidateQueries(['projects', accountId]);
  await client.refetchQueries(['profile', accountId], { exact: true });
  await client.cancelQueries(({ key }) => key[0] === 'search');
  client.removeQueries(['drafts'], { predicate: ({ key }) => key[1] === accountId });
}
```

In `refresh`, `invalidateQueries` marks matching projects stale and refreshes active queries. Then `refetchQueries` reloads the matching profile if it has an active, enabled query. The call to `cancelQueries` cancels all searches in progress and `removeQueries` drops the selected account’s drafts. Use `clear()` to empty the entire cache.

## Which components share a cache? {#choose-the-cache-lifetime}

Removing a component releases its model’s queries and mutations. Other components can keep using the same cache. The injector that provides `QUERY_CLIENT` determines who shares it. To give a [module](modules.md) or test an isolated cache, register the token in a child injector.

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

Calling `panel.destroy()` releases the panel’s client and its cache. A shared copy of `@xmob/queries` lets a module inherit the host’s client. If each bundle includes its own copy, the two `QUERY_CLIENT` tokens are different objects. Pass the host client into the module and register it with the module’s token using `{ provide: QUERY_CLIENT, useValue: hostClient }`. If you supply the client through `useValue`, call `client.destroy()` when you finish using it.

For [SSR](ssr.md), create a root per request. Populate the server cache before rendering and the browser cache with the same data before hydration. Components can read those entries immediately. Automatic requests wait until mount. If you supplied the client through `useValue`, you’re responsible for destroying it.

To supply your own cache, extend `BaseQueryClient` or implement `QueryClient`. The `subscribe(options, listener)` method must send the current state synchronously, notify the listener of changes and return an unsubscribe function.
