# createRouter

`createRouter(options?)` from `@xmob/routing` returns a `Router`. Register routes and wait for `router.start()` to match the current URL. Models with the same [root injector](create-injector.md) share a router through `inject.get(ROUTER)`.

Use in-memory history in tests to keep the browser URL intact.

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

After `user.open`, the history contains `/users/42` and `user.params.id` holds the string `'42'`.

## RouterOptions

| Option    | Behavior                                                                                                                                                                           |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `history` | Uses browser history when `window` exists and memory history otherwise. If you pass your own [history](/routing.md#choose-and-block-a-history), call `history.destroy()` yourself. |
| `baseUrl` | Adds a prefix to route paths. Defaults to an empty string.                                                                                                                         |
| `signal`  | Aborting this signal destroys the router.                                                                                                                                          |
| `onError` | Handles background errors. Defaults to `console.error`.                                                                                                                            |

## Define routes and groups {#routes}

- `route(path, options?)` returns a `Route`. `InputParams` describes what `open` and `createUrl` accept. `PathParams` describes the strings parsed from the URL. Use [`extend` for nested paths](/routing.md#matching-and-nested-paths).
- `virtual(options?)` creates a [`VirtualRoute`](/routing.md#virtual-routes) without a path of its own.
- `group(routes, options?)` creates a `RouteGroup`. To choose which route opens by default, pass `{ index: route }`.

## Navigate and check the result {#navigation}

Read the current URL from `location`, the open routes from `matches` and the [query parameters](/routing.md#work-with-query-parameters) from `query.data`. If no route with a path opens for the URL, `isNotFound` is `true`.

Pass a `Navigation` object to `router.navigate({ url, ...options })`. To move through history, call `back()`, `forward()` or `go(delta)`.

Await the navigation promise. You get `true` if the route opened, or `false` if the transition was blocked, cancelled or replaced by a newer one. Errors reject the promise. [Route guards](/routing.md#guard-a-transition) can block or redirect a transition.

Calling `router.destroy()` releases the routes and any history the router created itself.
