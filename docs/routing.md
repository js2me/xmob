# Routing and navigation

`@xmob/routing` makes the current route, path and query parameters observable. When you switch projects, you can [load the next project’s data](#load-data-or-connect-a-module) before the component mounts.

```sh
npm install @xmob/core @xmob/routing
```

Install [Zod](https://zod.dev/) separately if you need to validate or convert URL parameters. Routes and raw strings work without it.

```sh
npm install 'zod@^4.1.1'
```

## Declaring routes and passing parameters {#declare-routes}

Create a router for the app and declare the routes it needs at startup. Then `await router.start()` before rendering. It checks the URL already in the address bar, so a bookmarked link works on the first render. Calling `start()` again returns the same startup result.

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

Here `user.open` opens the second page of files for user `42`. Then `user.update` changes only the page number. The URL `/users/42?tab=files&page=3` keeps the user ID and the selected tab.

- `open` adds a history entry. `update` replaces the current entry and preserves unspecified path parameters, query parameters, hash and state. Use `replace: false` to keep the previous entry or `mergeQuery: false` to discard previous query parameters.
- `createUrl` builds a URL without opening it. Pass it to `router.history.createHref(url)` for links that also work with `#` navigation. To navigate to a known URL, use `router.navigate({ url, query, hash, state, replace })`.
- `back()`, `forward()` and `go(delta)` work on both the router and its history. Await the result. You get `true` once the change takes effect and `false` if the transition was refused, cancelled or overtaken by another one. An error rejects the promise.
- A group stays open while any member or descendant is open. Without an explicit index, the router looks for `index: true` and then the first subgroup it can open. If there’s no target, `canNavigate` is `false`. Here `pages.open()` opens the `home` route specified by `index`.

## How a URL matches nested routes {#matching-and-nested-paths}

The router opens every route that matches the entire path, along with its parents. For `/users/new`, both `/users/new` and `/users/:id` can appear in `router.matches`. A prefix alone won’t open a page.

Choose the page with `isOpened` and highlight the matching section of a menu with `isPathMatched`. Inspect `path` and decoded `params` for the match, or `parent`, `children` and `hasOpenedChildren` for its place in the tree. An inactive path has `null` parameters.

In the first example, no route matches `/users/42/unknown`. Now `router.isNotFound` is `true` and the app can show a 404 page. A [virtual route](#virtual-routes) can stay open.

Use `matchPath(path?)` to test an exact match without navigating. Here `baseUrl` supplies the `/app` prefix and `params` converts the string `id` into a numeric `projectId`.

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

Paths follow [path-to-regexp v8](https://github.com/pillarjs/path-to-regexp) syntax. TypeScript infers parameters from the pattern.

- `:id` is a required segment. `{/:tab}` makes the tab optional.
- `*path` captures several segments, such as `['src', 'index.ts']`.
- Optional groups can nest, as in `/calendar{/:year{/:month}}`, or cover a suffix, as in `/files/:name{.:ext}`.

A child inherits its parent’s path parameters and query schema. Raw path values are strings or arrays of strings. A `params` function can convert them or reject a match by returning `false` or `null`. The `project` route rejects `/app/projects/new` because `new` isn’t a number.

You can add routes after startup. After changing the tree, `await router.ready` while the router checks the current URL again. To remove a branch, call `route.destroy()` or pass a `signal` when declaring the route and abort it later.

## Check access before opening a page {#guard-a-transition}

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

Before opening `/account`, the router checks the session in `beforeOpen`. A `401` response redirects the user to `/login`. If the check passes, `afterOpen` opens a connection to `/api/activity`.

A redirect replaces the current entry by default. A redirect loop rejects the navigation promise.

The router calls `beforeClose` from children to parents, then `beforeOpen` from parents to children for routes that will open or update. Ties follow registration order. Any guard can return `false` to cancel the entire transition.

A guard receives the proposed location and an `AbortSignal`. A newer transition takes precedence even if the guard ignores cancellation. Back and Forward may change the URL before the check finishes. If the check fails, the router restores the previous entry.

The URL and route state update together. `afterOpen` receives a new signal that stays active across `afterUpdate` calls. On exit the router aborts it, runs the cleanup returned by `afterOpen` and calls `afterClose`. Errors from hooks at this point reach the caller, but the transition has already taken effect. Here the `abort` handler calls `source.close()`.

To control just one route, give it a reactive `checkOpened` predicate. Other matching routes stay open.

## Query parameters {#work-with-query-parameters}

Read raw parameters in `router.query.data`. To work without a router, pass a history to `createQueryParams`.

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

Calling `tag.set` adds two `tag` values to the URL. Then `query.update` changes the page number. The `#items` fragment stays in place.

- `query.set` replaces the search string. `query.update` merges fields and `query.delete` removes them. All three add a history entry by default. A single field’s `set` replaces the current entry. Use `{ replace }` to choose either behavior.
- Build a link with `query.createUrl(patch, path?)` or `field.createUrl(value)`. Updating the query keeps the fragment and runs the navigation guards.
- A raw value is a string, an array of strings for a repeated key, or `undefined` for a missing key. Write `null`, `undefined` or `[]` to remove it. `parseSearchString` and `buildSearchString` use `URLSearchParams`.

### Parsing and validating parameters with Zod {#validate-query-parameters-with-zod}

Use a map of Zod schemas in `query` for independent fields. Pass a Zod object for rules involving several fields, such as a date range. TypeScript infers the parsed types for route state, guards and writes. You can reuse a field schema in `query.param`. Here `z.object` uses `.refine` to check that the start date comes before or on the end date.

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

The URL supplies the string `'2'` in `page.rawValue`. The `pageNumber` schema converts it to the number `2` in `page.value`.

- A scalar field reads the first occurrence. `z.coerce.number()` parses numbers and `z.stringbool()` handles flags like `false` and `0`. An array field gets every occurrence. Even `tag=books` becomes `['books']`.
- Missing keys arrive as `undefined`. Allow them with `.optional()`, supply a default with `.default(value)` or recover from invalid input with `.catch(value)`. An unhandled validation error rejects the navigation before guards run or history changes. Standalone fields validate when you read `.value`.
- Each matching route runs its own synchronous schema. Children inherit parsed fields and can override them. A Zod object applies its refinements and its rules for unknown keys.
- To write a field back to the URL, the router calls `.encode()` with its parsed value. Dates become ISO strings. For a custom format like JSON, define both directions in [`z.codec()`](https://zod.dev/codecs). A one-way `.transform()` can read the URL but throws when you try to write it.

## Virtual routes {#virtual-routes}

A virtual route lets you open a dialog without giving it a separate path. Here `filters` follows the URL parameter `dialog=filters`, while `preview` uses `open()` and `close()`. Explicit calls to `open` and `close` run the corresponding handlers. Browser navigation updates the route without writing another history entry.

Inside `checkOpened`, `route.query` contains the proposed parameters while `router.query.data` still reflects the current URL. Keep `checkOpened` synchronous and free of side effects. Use `beforeClose` to block a transition.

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

While `hasUnsavedFilters` is `true`, `router.back()` returns `false` and the dialog stays open. After you save the filters, going back closes it.

## History and unsaved edits {#choose-and-block-a-history}

By default the router uses browser paths on the client and in-memory history on the server. For links like `#/settings` use `createHashHistory()`. To start in the middle of a list of in-memory entries, set `initialEntries` and `initialIndex`. When running in an `iframe`, pass its `window` to the browser or hash history.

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

While `dirty.get()` returns `true`, navigating to `/settings` triggers `blocker`. If the user agrees to discard edits, `dirty.set(false)` removes the block and `tx.retry()` repeats the navigation. Clear the block before calling `retry()`, or you’ll hit it again. An active blocker also enables the browser’s built-in warning when you close the tab.

`history.block` intercepts transitions and returns a function that removes the block. To remove `blockHistoryWhile`, call the returned `stop()` function or pass an `AbortSignal` and abort it later. To show blocker state in the UI, read `isBlocked`, `blockersCount` or `lastBlockedTx`. To log completed transitions, use `history.listen` and read `action` and `location`.

Calling `router.destroy()` releases the history the router created. If you passed in `history`, call `history.destroy()` yourself. Use one running router per history and write through its API so Back and Forward can find the right entries.

## A router for each server request {#request-scoped-routing-and-di}

The `ROUTER` token shares a router within a root. On the server, create an [injector](di.md) per request and initialize history with the incoming URL.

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

For `/projects/42`, `resolvePage` returns `{ projectId: '42', notFound: false }`. Calling `root.destroy()` releases the router. Release the history you supplied separately.

For [SSR](ssr.md), wait until rendering finishes before destroying the root. Declare the same routes in the browser before hydration.

## Loading data or a module on route entry {#load-data-or-connect-a-module}

Include `project.params?.id` in the [query key](queries.md) to cache each project separately. When the project changes, `query` loads its data. When the route closes, the options function returns `null` and xmob unsubscribes from the cache entry.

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

To connect a [module](modules.md#load-a-feature-on-demand), call `modules.connect` in `afterOpen`. Return `connection.disconnect` to disconnect on route closure. If the route closes while loading, xmob skips `mount`.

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
