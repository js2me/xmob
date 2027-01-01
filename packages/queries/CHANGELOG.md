# @xmob/queries

## 0.1.5

### Patch Changes

- 0db70ec: Reuse dependency links across reaction runs and speed up computed updates, array reads, record conversion and `toJS` snapshots. Bundles that use only `autorun` can omit the logic for `reaction` and `when`.

  Track the presence of a map key separately from the current entry. If a reaction reads a key and adds or deletes it during its first run, it can still observe later membership changes.

  An uncaught synchronous error in an `autorun` callback now goes to `console.error`. The subscription retries when a value read before the error changes. Production logs only the link to error 12. Pass `onError` to receive the original exception. Invalid static query options still fail during construction.

  The shared graph uses protocol 5. Upgrade core and the UI adapters together. Rebuild and deploy independently bundled modules together if they share observables or injectors.

  Raise the gzip budget for all core exports from 7,527 bytes to 8 KB (8,000 bytes). The full core measures 7,994 bytes after gzip compression. The class store budget rises from 4,352 to 4,608 bytes and the React class model with timers and child injection from 6,912 to 7,168 bytes. Other budgets stay unchanged.

- 76e6a44: Add links from package JSDoc comments to the relevant documentation sections.

## 0.1.4

### Patch Changes

- 70c6721: Remove the public `refBox` export. Import `observable` from `@xmob/core` and replace `refBox(value)` with `observable.box(value, { deep: false })` to preserve object identity. The `.get()` and `.set(next)` calls stay the same.

  Upgrade `@xmob/queries`, `@xmob/queries-api` and `@xmob/routing` together with core if you use them. These packages now use an internal helper to keep collection conversion out of their bundles.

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
