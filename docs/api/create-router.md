# createRouter

`createRouter(options?)` from `@xmob/routing` returns a `Router`. Declare the initial routes and await `start()` before navigating. In an [injection scope](create-injector.md), `inject(ROUTER)` resolves a router per root.

```ts
import { createMemoryHistory, createRouter } from '@xmob/routing';

const history = createMemoryHistory();
const router = createRouter({ history });
const user = router.route('/users/:id');

try {
  await router.start();
  await user.open({ params: { id: 42 } });
  console.log(user.isOpened, user.params?.id); // true 42
} finally {
  router.destroy();
  history.destroy();
}
```

## RouterOptions

| Option    | Behavior                                                                                                                                                          |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `history` | Defaults to browser history with a window and memory history otherwise. The caller owns an explicitly supplied [history](/routing.md#choose-and-block-a-history). |
| `baseUrl` | Prefix for route paths. Default is the empty string.                                                                                                              |
| `signal`  | Destroy the router when the signal aborts.                                                                                                                        |
| `onError` | Report background errors. Defaults to `console.error`.                                                                                                            |

## Routes

- `route(path, options?)` returns a `Route`. `InputParams` describes parameters accepted by `open` and `createUrl`. `PathParams` describes parsed URL values. Use [`extend` for nested paths](/routing.md#matching-and-nested-paths).
- `virtual(options?)` returns a [`VirtualRoute`](/routing.md#virtual-routes) for an overlay.
- `group(routes, options?)` returns a `RouteGroup`. Pass `{ index: route }` to choose the default target.

## Navigation

Read `location`, `matches`, `isNotFound` and [`query`](/routing.md#work-with-query-parameters) in a view or reaction. `navigate({ url, ...options })` accepts a `Navigation`. The router also exposes `back()`, `forward()` and `go(delta)`.

A navigation promise resolves to `true` for a committed transition and `false` for a refused, cancelled or superseded transition. Errors reject it. [Guards](/routing.md#guard-a-transition) can redirect or prevent navigation. Call `destroy()` to release the router and any history it created.
