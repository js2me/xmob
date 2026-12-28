# @xmob/solid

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
