# @xmob/core

## 0.1.12

### Patch Changes

- 0db70ec: Reuse dependency links across reaction runs and speed up computed updates, array reads, record conversion and `toJS` snapshots. Bundles that use only `autorun` can omit the logic for `reaction` and `when`.

  Track the presence of a map key separately from the current entry. If a reaction reads a key and adds or deletes it during its first run, it can still observe later membership changes.

  An uncaught synchronous error in an `autorun` callback now goes to `console.error`. The subscription retries when a value read before the error changes. Production logs only the link to error 12. Pass `onError` to receive the original exception. Invalid static query options still fail during construction.

  The shared graph uses protocol 5. Upgrade core and the UI adapters together. Rebuild and deploy independently bundled modules together if they share observables or injectors.

  Raise the gzip budget for all core exports from 7,527 bytes to 8 KB (8,000 bytes). The full core measures 7,994 bytes after gzip compression. The class store budget rises from 4,352 to 4,608 bytes and the React class model with timers and child injection from 6,912 to 7,168 bytes. Other budgets stay unchanged.

- 76e6a44: Add links from package JSDoc comments to the relevant documentation sections.
- cca15e0: Reactions reuse their first dependency link when several readers share a source. An isolated write can skip subscriber traversal when a computed value stays equal. Batched writes keep their lazy evaluation and subscriber order.
- 2f3d47d: Add Trace Explorer to compare calls, inspect source frames and follow reactions back to field writes through computed values. In development builds, opt into bounded previews of arguments and field changes independently. Activity keeps the full event stream with links back to operations. Open an observable from a write to inspect current readers, review its write history and watch its live value.

## 0.1.11

### Patch Changes

- ab6d74b: Register lazy local class providers with `inject.provide(Class, ...args)`. The constructor arguments are inferred, the service is created on its first lookup, existing providers keep precedence, and the normal scoped mount and disposal lifecycle is preserved.
- 75291df: Breaking change. Remove `@inject.model` and class dependency metadata. Declare local shared services with `inject.scoped(Service, ...args)` inside an ordinary model, and read them from descendants with `inject.get(Service)`. Select a parent injector or register explicit local providers at the composition site with `component(Model, view, { injector, providers })` or `createModel(Model, props, { injector, providers })`, before model construction. Fresh models created through `inject`, `inject.factory` and `inject.lazy` continue to own their child scope. The model CLI now generates a plain class.
- 2e7011e: Pass typed constructor arguments to `inject.scoped(Class, ...args)`, including generic classes and constructors with zero-argument overloads. The first local registration uses those arguments; existing providers and subsequent lookups reuse the same scoped service, with its normal mount and cleanup lifecycle.

## 0.1.10

### Patch Changes

- 46e1110: Point the npm homepage and the supported APIs link in the README to the xmob documentation on GitHub Pages.
- 511aae8: Make `keys`, `values` and `entries` react when `extendObservable` adds fields to an object made observable in place.
- b53204d: Allow `getAtom`, `onBecomeObserved` and `onBecomeUnobserved` to target an existing map entry before its first read. A reader waiting for a missing key now starts observing the value when it arrives, so a cache can cancel eviction. Hooks survive resubscriptions and value updates until the entry is deleted.
- a8cb9cc: Batch Solid updates from the same xmob action. A parent can now dispose its child before an effect reads cleared props, and consumers of multiple memos see the updated values together.
- eafa4e6: Preserve setters without getters as actions in `makeAutoObservable`, `observable` and `extendObservable`. Assignments now run the setter on every write and batch its changes, matching MobX.

## 0.1.9

### Patch Changes

- 0ace871: Run `xmob generate component UserCard` to create a React or Solid component and its view model, or `xmob generate model Session` for a standalone class. Both commands ship with core and preserve existing files. Use `@inject.model()` with no arguments to start with the default model settings.

  Core now packages the OpenAPI generator alongside the other CLI commands. Keep importing `defineConfig` and `generateApi` from `@xmob/queries-api/cli`. This adapter resolves the optional Swagger and Zod dependencies.

- 8379da0: Track replacements of function-valued fields in auto-observable classes and records. Infer actions and flows when storing callbacks in deep observable values. DevTools keeps those actions and flows callable and traces replacement handlers.

  Support large observable array replacements without spreading the input into function arguments. Reuse subscriptions when a reaction repeats or reorders its reads.

## 0.1.8

### Patch Changes

- 8544390: Speed up `shift()` on ordinary observable arrays by moving existing values in one operation. Keep custom array factories, index getters and overridden methods on the proxy so moved objects stay observable. Track a single array read for `some`, `every`, `findIndex` and `findLast` while keeping individual observable fields read by callbacks reactive.

  Speed up structural and shallow comparisons by checking keys and values in a single loop. Skip cycle tracking for primitives and identical references.

  Run synchronous reactions directly and avoid copying the pending queue when it contains just one reaction.

  Raise the full core gzip budget by 20 bytes to 6,676 bytes. Framework and internal reference box budgets stay unchanged.

- 91669f2: Preserve enumerable callback fields when spreading observable objects or copying them with `Object.assign`. Prototype methods and fields explicitly annotated as actions or flows stay out of the copy.
- 793625f: Breaking change. `inject(Class, ...args)` now creates a fresh model owned by the current injector. Capture `inject.factory(Class)` or `inject.lazy(() => import('./form'))` to create models later, including after `await`. Each call has its own lifetime and supports early cleanup with `using`.

  Use `inject.scoped(Class)` for one service per injector and `inject.singleton(Class)` for one per application root. Migrate existing lookups to `inject.get(token)` or `inject.optional(token)`, including in nested React and Solid views. Replace `inject(DestroyRef)` with `inject.get(Injector)` for manual cleanup. Upgrade the core, renderer and Vite plugin together.

  Declare typed keys with `inject.token<T>(description)` or share a key across independent bundles with `inject.token.shared<T>(id)`. Both work with existing providers and require no active injector.

  Configure model dependencies with `@inject.model({ injector: root, providers: [Cart] })`. Editors suggest both fields, and you can omit either one. Each instance gets its own local providers. Tests can override either option with `createModel`.

  The third argument of `component` accepts only `fallback`. React and Solid support `component(Model, view, { fallback: Loader })`. The placeholder receives the component props during SSR and hydration. The model starts after client mount.

## 0.1.7

### Patch Changes

- 6aeec6f: Speed up standalone and cached computed reads. Support `context` for computed getters and setters and respect map insertion order in structural and shallow comparisons.

  Avoid evaluating a discarded branch after a direct change. Align map observation hooks, array index equality and inferred action binding with MobX. Track a single array read for `findLastIndex` and skip value invalidation when only the order of map entries changes.

  Box comparers continue to receive the original input before conversion so rejected writes skip deep conversion.

## 0.1.6

### Patch Changes

- 96d7711: Expose live models, standalone stores, DI providers and reactive events to xmob DevTools in browser development builds. React and Solid report the renderer only for committed models.
- ebb1d81: Speed up repeated observable reads and reactions that track many inputs in a stable order.

## 0.1.5

### Patch Changes

- 8697812: Speed up class store creation, reaction updates, batched writes and common array, map and set operations. Observable objects store their metadata under a non-enumerable symbol. Call `makeObservable` and `makeAutoObservable` on extensible instances. The full core now has a 6.5 KiB gzip budget. The framework and internal reference box budgets are unchanged.

  The shared graph now uses protocol 4. Rebuild and deploy the host and independently bundled modules that share observables or injectors together. Protocols 3 and 4 keep separate reaction queues and injection contexts.

- 70c6721: Remove the public `refBox` export. Import `observable` from `@xmob/core` and replace `refBox(value)` with `observable.box(value, { deep: false })` to preserve object identity. The `.get()` and `.set(next)` calls stay the same.

  Upgrade `@xmob/queries`, `@xmob/queries-api` and `@xmob/routing` together with core if you use them. These packages now use an internal helper to keep collection conversion out of their bundles.

## 0.1.4

### Patch Changes

- 83269e3: Reuse computed results within an action or transaction, including nested calls and reads without subscribers. Changes to dependencies take effect on the next read. Release temporary caches after the outermost batch without starting external subscriptions.

  React and Solid reuse computed results within a synchronous server view. Model preparation and server renders leave no new subscriptions behind, including for getters with `keepAlive`.

  The shared graph now uses protocol 3. Rebuild and deploy the host and any independently bundled modules that share observables or injectors together. Protocol 2 and 3 runtimes keep separate reaction queues and injection contexts.

- 3f3c49a: Run first-observer hooks before computing the initial value. Track missing object fields and membership checks by key. Keep unchanged map lookups subscribed without rerunning them when `replace()` updates or reorders other entries.

  Production builds use short [error codes](https://js2me.github.io/xmob/errors/) and omit `enforceActions` warnings. Development builds keep the detailed diagnostics. Both modes link to the specific error page with a reproduction, a fix and AI prompts for diagnosis and repair. Cancellation and timeout messages are unchanged.

- 65ead35: Core now installs the `xmob` CLI. Run `xmob generate api` with `@xmob/queries-api` and `swagger-typescript-api` to generate typed HTTP endpoints from OpenAPI. The new package connects requests to xmob dependency injection, queries and mutations, with optional Zod validation and Vitest and MSW helpers.

  Use `infiniteQuery` in `@xmob/queries` or `endpoint.toInfiniteQuery()` to fetch pages in both directions, limit the retained window and refresh pages through the shared query cache.

## 0.1.3

### Patch Changes

- d9b76b8: Read the nearest component model or provider with `inject(Token)` directly in a React or Solid JSX function. Update the core, Vite plugin and your framework adapter together. The function shares its enclosing model's lifetime and subscriptions start only after the view commits.
- 171cab1: Declare local dependencies with `static providers` on a component model. React, Solid and `createModel()` register them before field initialization. Explicit `providers` options override matching tokens for that instance.
- 00a93e9: Breaking change before 1.0. Remove the `@xmob/core/signals` entry point. Use observable fields, `observable.box` or `refBox` for state, `computed(...).get()` for derived values and `transaction` to group writes. Replace scoped effects with `autorun(({ onCleanup }) => ...)` and call the returned disposer to stop early. The effect callback of `reaction` also accepts `onCleanup` in its third argument.

  Subscriptions now follow the current injector and wait for model activation. Queries and routing use the main core entry point. The shared graph and injection context changed. Upgrade all xmob packages together and rebuild independently bundled microfrontends.

  The undocumented MobX hooks `$mobx`, `_getGlobalState` and `_isComputingDerivation` are now limited to the opt-in `mobx` alias.

## 0.1.2

### Patch Changes

- 328ec83: Import dependency injection APIs and types alongside stores from `@xmob/core`. The existing `@xmob/core/di` entry point shares the same implementation and remains supported. The Vite `mobx` alias keeps its previous store exports so dynamic lookups can still exclude DI from the bundle.
- 2a9d881: Rename `createModuleHost` to `createModule`, `Microfrontend` to `Module`, and `Connection` to `ModuleConnection` in `@xmob/core/modules`. Update imports and call sites to use the new names.

## 0.1.1

### Patch Changes

- bb8ff57: Add npm installation commands and Vite setup examples to the package READMEs. Runtime behavior is unchanged.

## 0.1.0

### Minor Changes

- Track mutations in objects, arrays, maps and sets. Add computed values, reactions, actions and flows.
- Support scoped component models, dependency injection, signals and lazy modules.
