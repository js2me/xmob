# Queries and mutations

A project name might appear in the page header and in a card. If both ask for the same project at once, `@xmob/queries` can send one request and give both components the result. They need the same query key and the same `QueryClient`. Each client has its own cache.

```sh
npm install @xmob/core @xmob/queries
```

## Load and archive a project {#load-a-project}

The card below reads a project with `query` and sends a `PATCH` with `mutation`. In a [component model](models.md), both look up the client through the nearest injector. By default the root creates one on first use. To share a cache across component trees, give them the same [parent injector](models.md#component-options). The [Vite plugin](vite.md) tracks JSX reads in both React and Solid.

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

Render `<ProjectCard id={42} />` and click **Archive**. Suppose you open project 43 before the server replies. The card now reads `['project', 43]`, but `onSuccess` uses the ID passed to `mutate`. It updates project 42 and asks the project list to refresh.

Use an array of JSON values as the key. Include anything that changes which data you get, such as the account, project ID and filters. The order of fields in an object doesn’t matter. Keep credentials out of keys.

## Loading and refreshing data {#control-loading}

- For a fixed key, pass options as an object. When the key depends on props, pass a function. Return `null` until you have all the inputs, or set `enabled: false` to pause loading for a key you already know.
- Pass `signal` to `fetch`. The client can cancel the request when the last subscriber leaves. If a cancelled request finishes late, its response won’t overwrite the new data.
- `staleTime` is how long a result counts as fresh. In the example it’s 30 seconds. The default is `0`. `gcTime` is how long an unused entry stays in the cache, by default five minutes. Both options take milliseconds.
- Use `isLoading` for the initial loading screen and `isFetching` for a refresh indicator that also covers background requests. `refetch()` asks for new data and `invalidate()` marks the current entry stale.
- Replace cached data with `setData(next)` or `setData(previous => next)`. Store unsaved edits in [observable fields](stores.md).

**What if two saves overlap?** Each `mutate(variables)` call gets its own promise and its own `onSuccess`, `onError` and `onSettled` callbacks. Handle promise rejections even if the UI shows `error`. The displayed `data` and `error` describe the latest call, while `isPending` stays true until all calls finish. `reset()` clears the displayed result.

Destroying the mutation aborts its signal. The server may already have applied the change.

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

Each item in `data.pages` has a matching cursor in `data.pageParams`. To stop moving in either direction, return `null` or `undefined` from the corresponding cursor function. Check `hasPreviousPage` before calling `fetchPreviousPage()`. Each direction has its own status flags, such as `isFetchingNextPage` and `isFetchNextPageError`.

With `maxPages: 3`, fetching page four drops page one. Loading page one again drops page four. Omit `maxPages` or set it to zero to keep them all.

A refresh starts at the first retained cursor and follows the new cursors from there. The old pages stay visible until the entire refresh succeeds. Concurrent loads for the same key share a request.

If your server has an OpenAPI spec, you can [generate the client](queries-api.md) and use `.toInfiniteQuery()` on the endpoint.

## Run queries without an injector {#use-an-explicit-client}

Pass `client` directly to `query` and `mutation`. An explicit client takes priority even inside a model. This example runs without a server. Adding Lin invalidates the users list, so the next log includes both names.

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

`invalidateQueries` marks every match stale and refreshes active queries. `refetchQueries` reloads only entries with an active, enabled query. `clear()` empties the whole cache.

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

A shared copy of `@xmob/queries` lets a module inherit the host’s client. If each bundle includes its own copy, the two `QUERY_CLIENT` tokens are different objects. Pass the host client into the module and register it with the module’s token using `{ provide: QUERY_CLIENT, useValue: hostClient }`.

For [SSR](ssr.md), create a root per request. Populate the server cache before rendering and the browser cache with the same data before hydration. Components can read those entries immediately. Automatic requests wait until mount. If you supplied the client through `useValue`, you’re responsible for destroying it.

To supply your own cache, extend `BaseQueryClient` or implement `QueryClient`. The `subscribe(options, listener)` method must send the current state synchronously, notify the listener of changes and return an unsubscribe function.
