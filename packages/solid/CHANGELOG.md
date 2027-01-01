# @xmob/solid

## 0.1.9

### Patch Changes

- 0db70ec: Reuse dependency links across reaction runs and speed up computed updates, array reads, record conversion and `toJS` snapshots. Bundles that use only `autorun` can omit the logic for `reaction` and `when`.

  Track the presence of a map key separately from the current entry. If a reaction reads a key and adds or deletes it during its first run, it can still observe later membership changes.

  An uncaught synchronous error in an `autorun` callback now goes to `console.error`. The subscription retries when a value read before the error changes. Production logs only the link to error 12. Pass `onError` to receive the original exception. Invalid static query options still fail during construction.

  The shared graph uses protocol 5. Upgrade core and the UI adapters together. Rebuild and deploy independently bundled modules together if they share observables or injectors.

  Raise the gzip budget for all core exports from 7,527 bytes to 8 KB (8,000 bytes). The full core measures 7,994 bytes after gzip compression. The class store budget rises from 4,352 to 4,608 bytes and the React class model with timers and child injection from 6,912 to 7,168 bytes. Other budgets stay unchanged.

- 76e6a44: Add links from package JSDoc comments to the relevant documentation sections.

## 0.1.8

### Patch Changes

- 75291df: Breaking change. Remove `@inject.model` and class dependency metadata. Declare local shared services with `inject.scoped(Service, ...args)` inside an ordinary model, and read them from descendants with `inject.get(Service)`. Select a parent injector or register explicit local providers at the composition site with `component(Model, view, { injector, providers })` or `createModel(Model, props, { injector, providers })`, before model construction. Fresh models created through `inject`, `inject.factory` and `inject.lazy` continue to own their child scope. The model CLI now generates a plain class.

## 0.1.7

### Patch Changes

- a8cb9cc: Batch Solid updates from the same xmob action. A parent can now dispose its child before an effect reads cleared props, and consumers of multiple memos see the updated values together.

## 0.1.6

### Patch Changes

- 793625f: Breaking change. `inject(Class, ...args)` now creates a fresh model owned by the current injector. Capture `inject.factory(Class)` or `inject.lazy(() => import('./form'))` to create models later, including after `await`. Each call has its own lifetime and supports early cleanup with `using`.

  Use `inject.scoped(Class)` for one service per injector and `inject.singleton(Class)` for one per application root. Migrate existing lookups to `inject.get(token)` or `inject.optional(token)`, including in nested React and Solid views. Replace `inject(DestroyRef)` with `inject.get(Injector)` for manual cleanup. Upgrade the core, renderer and Vite plugin together.

  Declare typed keys with `inject.token<T>(description)` or share a key across independent bundles with `inject.token.shared<T>(id)`. Both work with existing providers and require no active injector.

  Configure model dependencies with `@inject.model({ injector: root, providers: [Cart] })`. Editors suggest both fields, and you can omit either one. Each instance gets its own local providers. Tests can override either option with `createModel`.

  The third argument of `component` accepts only `fallback`. React and Solid support `component(Model, view, { fallback: Loader })`. The placeholder receives the component props during SSR and hydration. The model starts after client mount.

## 0.1.5

### Patch Changes

- 1fdfcba: Deprecate `obs` while keeping it available for `mobx-solid` compatibility. With `xmob()`, read observables directly in JSX or use Solid's `createMemo` for derived values.

## 0.1.4

### Patch Changes

- 96d7711: Expose live models, standalone stores, DI providers and reactive events to xmob DevTools in browser development builds. React and Solid report the renderer only for committed models.

## 0.1.3

### Patch Changes

- 83269e3: Reuse computed results within an action or transaction, including nested calls and reads without subscribers. Changes to dependencies take effect on the next read. Release temporary caches after the outermost batch without starting external subscriptions.

  React and Solid reuse computed results within a synchronous server view. Model preparation and server renders leave no new subscriptions behind, including for getters with `keepAlive`.

  The shared graph now uses protocol 3. Rebuild and deploy the host and any independently bundled modules that share observables or injectors together. Protocol 2 and 3 runtimes keep separate reaction queues and injection contexts.

## 0.1.2

### Patch Changes

- d9b76b8: Read the nearest component model or provider with `inject(Token)` directly in a React or Solid JSX function. Update the core, Vite plugin and your framework adapter together. The function shares its enclosing model's lifetime and subscriptions start only after the view commits.

## 0.1.1

### Patch Changes

- bb8ff57: Add npm installation commands and Vite setup examples to the package READMEs. Runtime behavior is unchanged.

## 0.1.0

### Minor Changes

- Track observable reads alongside Solid signals. Support scoped models, server rendering and hydration.
