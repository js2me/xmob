# Routing and navigation

Open `/users/42?tab=files&page=2` in a new tab. The app should show page two of user 42’s files. With `@xmob/routing` the path, filters and current route are observable, so a model can load the right data even before a component mounts.

```sh
npm install @xmob/core @xmob/routing
```

You can use the router and read raw query strings on their own. The first example also uses [Zod](https://zod.dev/) to turn `page` into a number and check the tab name. Install it separately if you want that validation.

```sh
npm install 'zod@^4.1.1'
```

## Open a user’s files {#declare-routes}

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

- `open` adds a history entry. Here `update` changes just `page` to `3`. It keeps the user ID, the `files` tab, the hash and any history state. To keep the previous entry too, pass `replace: false`. To drop the old filters, use `mergeQuery: false`.
- `createUrl` builds a URL without opening it. Pass the result to `history.createHref(url)` for a link that also works with hash history. To navigate to a URL you already have, use `router.navigate({ url, query, hash, state, replace })`.
- `back()`, `forward()` and `go(delta)` work on both the router and its history. Await the result. You get `true` once the change takes effect and `false` if the transition was refused, cancelled or overtaken by another one. An error rejects the promise.
- A group stays open while any member or descendant is open. `pages.open()` goes home because we chose `home` as its index. Without an explicit index, the router looks for `index: true` and then the first subgroup it can open. If there’s no target, `canNavigate` is `false`.

## How a URL matches nested routes {#matching-and-nested-paths}

The router opens every route that matches the entire path, along with its parents. For `/users/new`, both `/users/new` and `/users/:id` can appear in `router.matches`. A prefix alone won’t open a page. With only the routes above, `/users/42/unknown` gives a 404. A virtual route can stay open on that page.

Choose the page with `isOpened` and highlight the matching section of a menu with `isPathMatched`. Inspect `path` and decoded `params` for the match, or `parent`, `children` and `hasOpenedChildren` for its place in the tree. An inactive path has `null` parameters.

Use `matchPath(path?)` to test an exact match without navigating. The example below also attaches a title via `meta` and converts the ID to a number.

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

A child inherits its parent’s path parameters and query schema. Raw path values are strings or arrays of strings. A `params` function can convert them or reject a match by returning `false` or `null`.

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

Before opening `/account`, the router checks the session. A `401` sends the user to `/login`. A redirect replaces the current entry by default. A redirect loop rejects the navigation promise.

The router calls `beforeClose` from children to parents, then `beforeOpen` from parents to children for routes that will open or update. Ties follow registration order. Any guard can return `false` to cancel the entire transition.

A guard gets the proposed location and an `AbortSignal`. If the user navigates again, the new transition wins even if the guard ignores cancellation. Back and Forward may change the address bar while a check is pending. If the check fails, the router restores the previous entry.

The URL and route state update together. `afterOpen` receives a new signal that stays active across `afterUpdate` calls. On exit the router aborts it, runs the cleanup returned by `afterOpen` and calls `afterClose`. In the example, the signal closes the event stream. Errors from hooks at this point reach the caller, but the transition has already taken effect.

To control just one route, give it a reactive `checkOpened` predicate. Other matching routes stay open.

## Keep filters in the URL {#work-with-query-parameters}

`router.query` gives you the raw parameters. If you only need filters, pair `createQueryParams` with a history. This example adds two `tag` values and turns the page without losing the `#items` fragment.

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

- `query.set` replaces the search string. `query.update` merges fields and `query.delete` removes them. All three add a history entry by default. A single field’s `set` replaces the current entry. Use `{ replace }` to choose either behavior.
- Build a link with `query.createUrl(patch, path?)` or `field.createUrl(value)`. Updating the query keeps the fragment and runs the navigation guards.
- A raw value is a string, an array of strings for a repeated key, or `undefined` for a missing key. Write `null`, `undefined` or `[]` to remove it. `parseSearchString` and `buildSearchString` use `URLSearchParams`.

### Parse and validate filters with Zod {#validate-query-parameters-with-zod}

The URL contains `page=2`, so the raw value is the string `"2"`. A Zod schema gives you the number `2`. Pass a map of field schemas to `query` as above, or use a Zod object if you need to check fields together, such as a pair of dates. TypeScript infers the parsed types for route state, guards and writes. You can reuse a field schema in `query.param`.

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

- A scalar field reads the first occurrence. `z.coerce.number()` parses numbers and `z.stringbool()` handles flags like `false` and `0`. An array field gets every occurrence. Even `tag=books` becomes `['books']`.
- Missing keys arrive as `undefined`. Allow them with `.optional()`, supply a default with `.default(value)` or recover from invalid input with `.catch(value)`. An unhandled validation error rejects the navigation before guards run or history changes. Standalone fields validate when you read `.value`.
- Each matching route runs its own synchronous schema. Children inherit parsed fields and can override them. A Zod object applies its refinements and its rules for unknown keys.
- To write a field back to the URL, the router calls `.encode()` with its parsed value. Dates become ISO strings. For a custom format like JSON, define both directions in [`z.codec()`](https://zod.dev/codecs). A one-way `.transform()` can read the URL but throws when you try to write it.

## Virtual routes for dialogs {#virtual-routes}

A dialog may need a Back button without a path of its own. Here `filters` follows `?dialog=filters`, while `preview` just keeps an ID in memory. The custom `open` and `close` handlers run when you call them. When the URL changes on its own, the dialog follows it without writing back to history.

Inside `checkOpened`, read `route.query` from the argument. It contains the proposed filters, so `beforeClose` can refuse Back while edits are unsaved and keep the dialog and URL in sync. Elsewhere, `router.query` still shows the current URL. Keep `checkOpened` synchronous and avoid changing state in it.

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

## History and unsaved edits {#choose-and-block-a-history}

By default the router uses browser paths on the client and in-memory history on the server. For links like `#/settings` use `createHashHistory()`. For an iframe, pass its `window` to either browser history factory. To start in the middle of a list of in-memory entries, set `initialEntries` and `initialIndex`.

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

While `dirty` is true, `blockHistoryWhile` asks before leaving. Clear the block before calling `retry()`, or you’ll hit it again. An active blocker also enables the browser’s built-in warning when you close the tab.

`history.block` intercepts transitions and returns a function that removes the block. `blockHistoryWhile` can also take an `AbortSignal` for cleanup. To show blocker state in the UI, read `isBlocked`, `blockersCount` or `lastBlockedTx`. To log completed transitions, use `history.listen` and read `action` and `location`.

A router destroys a history it created. If you passed one in, destroy it yourself. Use one running router per history and write through its API so Back and Forward can find the right entries.

## A router for each server request {#request-scoped-routing-and-di}

The `ROUTER` token gives models in the same root access to one router. On the server, register a factory in a new [injector](di.md) for each request. Start the history at the incoming URL. The injector will release the router, but we created the history separately, so the example releases it too.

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

For [SSR](ssr.md), wait until rendering finishes before destroying the root. Declare the same routes in the browser before hydration.

## Load a project or panel when a route opens {#load-data-or-connect-a-module}

The [query](queries.md) below reads the open project’s ID. If the user switches projects, the key changes. If the user leaves the page, the function returns `null` and releases the subscription. The query client handles cancellation and caching.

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

To load a [module](modules.md#load-a-feature-on-demand) on entry, connect it in `afterOpen` and return `connection.disconnect`. If the user leaves before the code arrives, the panel won’t mount.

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
