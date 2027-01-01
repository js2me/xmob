# @xmob/routing

## 0.1.3

### Patch Changes

- 76e6a44: Add links from package JSDoc comments to the relevant documentation sections.

## 0.1.2

### Patch Changes

- 70c6721: Remove the public `refBox` export. Import `observable` from `@xmob/core` and replace `refBox(value)` with `observable.box(value, { deep: false })` to preserve object identity. The `.get()` and `.set(next)` calls stay the same.

  Upgrade `@xmob/queries`, `@xmob/queries-api` and `@xmob/routing` together with core if you use them. These packages now use an internal helper to keep collection conversion out of their bundles.

## 0.1.1

### Patch Changes

- f21b759: Breaking change before 1.0. Replace the built-in `codecs` and `QueryCodec` exports with optional Zod 4.1.1+ support. Pass a map of Zod fields or a `z.object(...)` to a route’s `query` option. Use `query.param('page', z.coerce.number().catch(1))` for a typed field. Routes and raw fields such as `query.param('page')` work without installing Zod.
- 00a93e9: Breaking change before 1.0. Remove the `@xmob/core/signals` entry point. Use observable fields, `observable.box` or `refBox` for state, `computed(...).get()` for derived values and `transaction` to group writes. Replace scoped effects with `autorun(({ onCleanup }) => ...)` and call the returned disposer to stop early. The effect callback of `reaction` also accepts `onCleanup` in its third argument.

  Subscriptions now follow the current injector and wait for model activation. Queries and routing use the main core entry point. The shared graph and injection context changed. Upgrade all xmob packages together and rebuild independently bundled microfrontends.

  The undocumented MobX hooks `$mobx`, `_getGlobalState` and `_isComputingDerivation` are now limited to the opt-in `mobx` alias.

## 0.1.0

### Minor Changes

- a8cca09: Add typed reactive routes, navigation guards, browser, hash and memory history, and URL query codecs.
