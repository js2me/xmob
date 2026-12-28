# @xmob/queries-api

## 0.1.1

### Patch Changes

- 70c6721: Remove the public `refBox` export. Import `observable` from `@xmob/core` and replace `refBox(value)` with `observable.box(value, { deep: false })` to preserve object identity. The `.get()` and `.set(next)` calls stay the same.

  Upgrade `@xmob/queries`, `@xmob/queries-api` and `@xmob/routing` together with core if you use them. These packages now use an internal helper to keep collection conversion out of their bundles.

## 0.1.0

### Minor Changes

- 65ead35: Core now installs the `xmob` CLI. Run `xmob generate api` with `@xmob/queries-api` and `swagger-typescript-api` to generate typed HTTP endpoints from OpenAPI. The new package connects requests to xmob dependency injection, queries and mutations, with optional Zod validation and Vitest and MSW helpers.

  Use `infiniteQuery` in `@xmob/queries` or `endpoint.toInfiniteQuery()` to fetch pages in both directions, limit the retained window and refresh pages through the shared query cache.
