# @xmob/routing

Typed routes, navigation history and URL query parameters for xmob. The same router runs in the browser, on the server and in tests.

```sh
npm install @xmob/core @xmob/routing
```

```ts
import { autorun } from '@xmob/core';
import { codecs, createRouter } from '@xmob/routing';

const router = createRouter();
const users = router.route('/users');
const user = users.extend('/:id', {
  query: { tab: codecs.enum(['profile', 'files']), page: codecs.number(1) },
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

Create one router per app or server request. Guards can cancel or redirect a transition before the active routes change. Use `createMemoryHistory({ initialEntries: [url] })` to start at a request URL without a browser.

[Routing guide](https://js2me.github.io/xmob/routing) · [Source](https://github.com/js2me/xmob/tree/main/packages/routing)
