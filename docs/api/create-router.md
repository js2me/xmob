# createRouter

`createRouter(options?)` from `@xmob/routing` returns a `Router`. Register your routes, then wait for `start()` before opening one. With [dependency injection](create-injector.md), `inject.get(ROUTER)` gives you one router per root.

This example opens `/users/42` in memory. It leaves the browser address bar alone.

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

| Option    | Behavior                                                                                                                                                                       |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `history` | Uses browser history when `window` exists and memory history otherwise. If you pass your own [history](/routing.md#choose-and-block-a-history), call its `destroy()` yourself. |
| `baseUrl` | Adds a prefix to route paths. Defaults to an empty string.                                                                                                                     |
| `signal`  | Aborting this signal destroys the router.                                                                                                                                      |
| `onError` | Handles background errors. Defaults to `console.error`.                                                                                                                        |

## Define routes and groups {#routes}

- `route(path, options?)` returns a `Route`. `InputParams` describes what `open` and `createUrl` accept. `PathParams` describes the strings parsed from the URL. Use [`extend` for nested paths](/routing.md#matching-and-nested-paths).
- Use `virtual(options?)` to create a [`VirtualRoute`](/routing.md#virtual-routes) for a panel or dialog.
- `group(routes, options?)` creates a `RouteGroup`. To choose which route opens by default, pass `{ index: route }`.

## Navigate and check the result {#navigation}

Read `location`, `matches`, `isNotFound` and [`query`](/routing.md#work-with-query-parameters) in a component or reaction. Pass a `Navigation` object to `navigate({ url, ...options })`. To move through history, call `back()`, `forward()` or `go(delta)`.

Await the navigation promise. You get `true` if the route opened, or `false` if the transition was blocked, cancelled or replaced by a newer one. Errors reject the promise. [Route guards](/routing.md#guard-a-transition) can block or redirect a transition.

When you call `destroy()`, the router also closes any history it created itself.
