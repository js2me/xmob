# @xmob/queries

## 0.1.3

### Patch Changes

- 65ead35: Core now installs the `xmob` CLI. Run `xmob generate api` with `@xmob/queries-api` and `swagger-typescript-api` to generate typed HTTP endpoints from OpenAPI. The new package connects requests to xmob dependency injection, queries and mutations, with optional Zod validation and Vitest and MSW helpers.

  Use `infiniteQuery` in `@xmob/queries` or `endpoint.toInfiniteQuery()` to fetch pages in both directions, limit the retained window and refresh pages through the shared query cache.

## 0.1.2

### Patch Changes

- 00a93e9: Breaking change before 1.0. Remove the `@xmob/core/signals` entry point. Use observable fields, `observable.box` or `refBox` for state, `computed(...).get()` for derived values and `transaction` to group writes. Replace scoped effects with `autorun(({ onCleanup }) => ...)` and call the returned disposer to stop early. The effect callback of `reaction` also accepts `onCleanup` in its third argument.

  Subscriptions now follow the current injector and wait for model activation. Queries and routing use the main core entry point. The shared graph and injection context changed. Upgrade all xmob packages together and rebuild independently bundled microfrontends.

  The undocumented MobX hooks `$mobx`, `_getGlobalState` and `_isComputingDerivation` are now limited to the opt-in `mobx` alias.

## 0.1.1

### Patch Changes

- 5c1f9a1: Document the compatible core version and how to refresh a shared query after a mutation.

## 0.1.0

### Minor Changes

- 925e7c5: Add reactive queries and mutations with a shared, scoped query client, cancellation, cache invalidation and server rendering support.
