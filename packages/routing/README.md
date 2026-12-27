# @xmob/routing

Typed routes, navigation history and URL query parameters for xmob. The same router runs in the browser, on the server and in tests.

```sh
npm install @xmob/core @xmob/routing
```

Routes and raw query parameters work without Zod. The typed query example below uses [Zod](https://zod.dev/) as an optional peer dependency.

```sh
npm install 'zod@^4.1.1'
```

```ts
import { autorun } from '@xmob/core';
import { createRouter } from '@xmob/routing';
import { z } from 'zod';

const router = createRouter();
const users = router.route('/users');
const user = users.extend('/:id', {
  query: {
    tab: z.enum(['profile', 'files']).optional(),
    page: z.coerce.number().int().positive().catch(1),
  },
});

await router.start();
const stop = autorun(() => {
  if (user.isOpened) console.log(user.params?.id, user.query.page);
});

await user.open({ params: { id: 42 }, query: { tab: 'files' } });
await user.update({ query: { page: 2 } });
// /users/42?tab=files&page=2

stop();
router.destroy();
```

Pass a `z.object(...)` as `query` to validate several fields together. Use `router.query.param('page')` to read the raw value or `router.query.param('page', z.coerce.number().default(1))` to read and write a number.

Create one router per app or server request. Guards can cancel or redirect a transition before the active routes change. Use `createMemoryHistory({ initialEntries: [url] })` to start at a request URL without a browser.

[Routing guide](https://js2me.github.io/xmob/routing) · [Source](https://github.com/js2me/xmob/tree/main/packages/routing)
