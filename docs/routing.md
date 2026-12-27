# Routing and navigation

Install `@xmob/routing` to make URLs and navigation state available to xmob stores, models and views. It works without a renderer.

```sh
npm install @xmob/core @xmob/routing
```

Routes and raw query parameters work without Zod. The typed query example below uses [Zod](https://zod.dev/) as an optional peer dependency.

```sh
npm install 'zod@^4.1.1'
```

## Declare routes

Create one router per application. Declare the initial routes, then await `start()` before rendering. This checks the current URL, including links opened in a new tab. Repeated calls share the startup result.

```ts
import { autorun } from '@xmob/core';
import { createRouter } from '@xmob/routing';
import { z } from 'zod';

const router = createRouter();
const home = router.route('/');
const users = router.route('/users');
const user = users.extend('/:id', {
  query: {
    tab: z.enum(['profile', 'files']).optional(),
    page: z.coerce.number().int().positive().catch(1),
  },
});
const pages = router.group({ home, users }, { index: home });

await router.start();
const stop = autorun(() => {
  if (router.isNotFound) console.log('Page not found');
  if (user.isOpened) console.log(user.params?.id, user.query.tab, user.query.page);
});

await user.open({ params: { id: 42 }, query: { tab: 'files', page: 2 } });
await user.update({ query: { page: 3 } });
// /users/42?tab=files&page=3

const url = user.createUrl({ params: { id: 15 } });
console.log(url, router.history.createHref(url));
await pages.open(); // Home
stop();
router.destroy();
```

- `open` adds an entry. `update` changes an open route in place and preserves omitted path parameters, query fields, hash and state. Pass `replace: false` to keep the previous entry, or `mergeQuery: false` to clear old filters.
- `createUrl` builds a URL without navigating. Use `history.createHref(url)` for an anchor, including in hash mode. `router.navigate({ url, query, hash, state, replace })` accepts an application URL.
- Use `back()`, `forward()` and `go(delta)` on the router or history. Await the returned promise before reading the outcome. A committed transition resolves to `true`. A refused, cancelled or superseded transition resolves to `false`. Errors reject the promise.
- A group is open when a member or its child is open. `open()` delegates to the explicit index, a member with `index: true` or the first navigable subgroup. Without a target, `canNavigate` is false.

## Matching and nested paths

Every complete match opens along with its declared ancestors. If both `/users/new` and `/users/:id` match, both appear in `router.matches`. A path such as `/users/42/unknown` has no match unless you declare one. Virtual routes can remain open on a 404.

Use `isOpened` to choose content and `isPathMatched` for prefix highlighting. A route exposes its matched `path`, decoded `params`, `parent`, `children` and `hasOpenedChildren`. `matchPath(path?)` checks an exact match without navigating. Inactive paths have null parameters. Pass `meta` for application data such as a page title.

```ts
import { createRouter } from '@xmob/routing';

const router = createRouter({ baseUrl: '/app' });
const project = router.route('/projects/:id', {
  params: ({ id }) => /^\d+$/.test(id) && { projectId: Number(id) },
  meta: { title: 'Project' },
});
const files = project.extend('/files{/*path}');

console.log(project.matchPath('/app/projects/7')?.params.projectId); // 7
console.log(files.createUrl({ params: { id: 7, path: ['src', 'index.ts'] } }));
// /app/projects/7/files/src/index.ts
```

Use [path-to-regexp v8](https://github.com/pillarjs/path-to-regexp) syntax. TypeScript infers required `:id` segments, optional groups such as `{/:tab}` and named wildcards such as `*path`. Groups can nest as in `/calendar{/:year{/:month}}` or cover part of a segment as in `/files/:name{.:ext}`. A child inherits its parent’s path parameters and query schema. Values read from the path are strings or arrays of strings. A route can transform them with `params` or return `false` or `null` to reject a match.

Register routes later with the same methods. Await `router.ready` after changing the route tree to wait for the current URL to be checked again. Call `route.destroy()` to remove a route and its descendants, or provide an `AbortSignal` as `signal` when declaring a route.

## Guard a transition

```ts
import { createRouter } from '@xmob/routing';

const router = createRouter();
router.route('/login');
const account = router.route('/account', {
  async beforeOpen({ signal }) {
    const response = await fetch('/api/session', { signal });
    if (response.status === 401) return { url: '/login', replace: true };
    if (!response.ok) throw new Error(response.statusText);
  },
  afterOpen({ signal }) {
    const source = new EventSource('/api/activity');
    signal.addEventListener('abort', () => source.close(), { once: true });
  },
});

await router.start();
console.log(account.isOpening, account.isOpened, account.isClosing);
```

The router runs `beforeClose` from children to parents, then `beforeOpen` on incoming and updated matches from parents to children. Ties follow registration order. Return `false` to cancel the entire transition, or return a redirect. A redirect replaces the entry by default. A cycle rejects the navigation.

Guards see the destination location and a signal that aborts when navigation is cancelled. A newer transition wins even if a guard ignores its signal. Browser Back and Forward can move the address bar before a guard completes. On refusal, the history returns to the previous entry.

The new location and route state become observable together. `afterOpen` receives a separate signal that stays live through `afterUpdate`. On exit the router aborts it, runs any cleanup returned by `afterOpen` and calls `afterClose`. Hook failures after a commit propagate without undoing the completed transition. Use `checkOpened` to control one route with a reactive predicate. The other matches stay active.

## Work with query parameters

`router.query` exposes raw URL values. You can also use a history and individual fields without a router or a schema.

```ts
import { createMemoryHistory, createQueryParams } from '@xmob/routing';

const history = createMemoryHistory({ initialEntries: ['/catalog?page=2#items'] });
const query = createQueryParams({ history });
const tag = query.param('tag');

await tag.set(['books', 'music']);
console.log(tag.value); // ['books', 'music']
await query.update({ page: 3 });
console.log(history.locationUrl); // /catalog?page=3&tag=books&tag=music#items
await query.delete(['tag']);
history.destroy();
```

- `set` replaces the search string, `update` merges keys and `delete` removes them. These methods push by default. A single field’s `set` replaces by default. Override either behavior with `{ replace }`.
- Use `query.createUrl(patch, path?)` or `field.createUrl(value)` for links. Query writes preserve the fragment and go through navigation guards.
- Raw values are strings, repeated keys are arrays and absent keys are undefined. Use `null`, `undefined` or an empty array to remove a key. `parseSearchString` and `buildSearchString` use `URLSearchParams`.

### Validate query parameters with Zod

Pass a map of Zod fields to `query` as in the first example, or pass a Zod object to validate several fields together. TypeScript infers the parsed values for route state, guards and writes. You can share a field schema with `query.param`.

```ts
import { createMemoryHistory, createRouter } from '@xmob/routing';
import { z } from 'zod';

const history = createMemoryHistory({ initialEntries: ['/catalog?page=2&tag=books'] });
const router = createRouter({ history });
const pageNumber = z.coerce.number().int().positive().catch(1);
const catalog = router.route('/catalog', {
  query: z
    .object({
      page: pageNumber,
      tag: z.array(z.string()).default([]),
      archived: z.stringbool().default(false),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    })
    .refine(({ from, to }) => !from || !to || from <= to),
});

await router.start();
const page = router.query.param('page', pageNumber);
console.log(page.value, page.rawValue); // 2, "2"
console.log(catalog.query.tag); // ['books']
await page.set(3);
await catalog.update({ query: { archived: true } });
// /catalog?page=3&tag=books&archived=true

router.destroy();
history.destroy();
```

- Scalars read the first occurrence. Use `z.coerce.number()` for numeric strings and `z.stringbool()` for flags such as `false` and `0`. An array field receives all occurrences, including a single item.
- A missing key passes `undefined` to the schema. Use `.optional()` to allow it, `.default(value)` for a missing value or `.catch(value)` for a validation fallback. An unhandled validation error rejects navigation before guards run or history changes. A standalone field validates when you read `.value`.
- Each matched route checks its own schema. A child inherits parsed parent fields and can override them. A Zod object runs its refinements and applies its unknown-key policy. Use synchronous schemas.
- Writes call the field’s `.encode()` with its parsed value. Dates use ISO strings. For custom formats such as JSON, use [`z.codec()`](https://zod.dev/codecs) with both `decode` and `encode`. A one-way `.transform()` works for reads and throws on writes.

## Virtual routes

A virtual route can hold local parameters or follow reactive state. This dialog follows a query field so Back closes it. The custom handlers run on manual commands. External changes are observed without writing the URL again.

For a URL-controlled dialog, read `route.query` from the argument of `checkOpened`. The router passes the proposed query to this predicate before navigation. A `beforeClose` guard can then refuse Back and keep both the dialog and its URL. Reads of `router.query` elsewhere still reflect the committed location. Keep the predicate synchronous and free of side effects.

```ts
import { createRouter } from '@xmob/routing';

const router = createRouter();
let hasUnsavedFilters = false;
const filters = router.virtual({
  checkOpened: (route) => route.query.dialog === 'filters',
  beforeClose: () => !hasUnsavedFilters,
  open: () => router.query.update({ dialog: 'filters' }),
  close: () => router.query.delete(['dialog']),
});
const preview = router.virtual<{ id: number }>();

await router.start();
await filters.open();
hasUnsavedFilters = true;
await router.back(); // false, the dialog stays open
hasUnsavedFilters = false;
await router.back(); // true
await preview.open({ params: { id: 42 } });
await preview.close();
router.destroy();
```

## Choose and block a history

The default history uses browser paths in the client and memory on the server. Choose `createHashHistory()` for URLs such as `#/settings`. Pass an explicit `window` to either browser factory for an iframe. A memory history accepts `initialEntries` and `initialIndex`.

```ts
import { observable } from '@xmob/core';
import { blockHistoryWhile, createBrowserHistory, createRouter } from '@xmob/routing';

const history = createBrowserHistory();
const router = createRouter({ history });
const dirty = observable.box(false);
const stop = blockHistoryWhile(dirty.get, {
  history,
  blocker(tx) {
    if (window.confirm('Discard your edits?')) {
      dirty.set(false);
      void tx.retry().catch(console.error);
    }
  },
});

await router.start();
dirty.set(true);
await router.navigate({ url: '/settings' });
stop();
router.destroy();
history.destroy();
```

`history.listen` receives committed changes with `action` and `location`. `history.block` intercepts a transition and returns an unblock function. Remove the block before calling `retry()`. Read `isBlocked`, `blockersCount` and `lastBlockedTx` reactively. `blockHistoryWhile` can also take an `AbortSignal` for cleanup. A blocker enables the browser’s native unload prompt while active.

A router owns the history it creates. An explicitly supplied history stays alive after router disposal. Attach only one started router to a history at a time. Write through the history API so entries can be tracked across Back and Forward.

## Request-scoped routing and DI

Use the `ROUTER` token to inject one router per root. Override it for each request with a factory. The [injector](di.md) disposes the router when the request finishes. Keep a separately created history under the same owner.

```ts
import { createInjector } from '@xmob/core';
import { ROUTER, createMemoryHistory, createRouter } from '@xmob/routing';

export async function resolvePage(url: string) {
  const root = createInjector([
    {
      provide: ROUTER,
      useFactory: () =>
        createRouter({ history: createMemoryHistory({ initialEntries: [url] }) }),
    },
  ]);
  const router = root.get(ROUTER);
  const project = router.route('/projects/:id');
  try {
    await router.start();
    return { projectId: project.params?.id, notFound: router.isNotFound };
  } finally {
    root.destroy();
    router.history.destroy();
  }
}
```

For [server rendering](ssr.md), keep the root alive through rendering. Declare the same routes in the client before hydration.

## Load data or connect a module

A reactive [query](queries.md) can follow an open route. Returning `null` releases the subscription when the route closes. The query client owns request cancellation and caching.

```ts
import { createRouter } from '@xmob/routing';
import { createQueryClient, query } from '@xmob/queries';

const router = createRouter();
const client = createQueryClient();
const project = router.route('/projects/:id');
const details = query(() => {
  const id = project.params?.id;
  if (!project.isOpened || !id) return null;
  return {
    client,
    key: ['project', id],
    fn: async ({ signal }) => {
      const response = await fetch('/api/projects/' + encodeURIComponent(id), { signal });
      if (!response.ok) throw new Error(response.statusText);
      return response.json();
    },
  };
});

await router.start();
export function shutdown() {
  details.destroy();
  client.destroy();
  router.destroy();
}
```

Use the cleanup returned by `afterOpen` to disconnect a [module](modules.md#load-a-feature-on-demand) when the route closes. Leaving while the loader is pending prevents a late mount.

```ts
import { createModule, type ModuleLoader } from '@xmob/core/modules';
import { createRouter } from '@xmob/routing';

export function createWorkspace(load: ModuleLoader) {
  const modules = createModule();
  const router = createRouter();
  router.route('/review', {
    afterOpen() {
      const connection = modules.connect('review', load);
      void connection.ready.catch(console.error);
      return connection.disconnect;
    },
  });
  return {
    start: () => router.start(),
    destroy() {
      router.destroy();
      modules.destroy();
    },
  };
}
```
