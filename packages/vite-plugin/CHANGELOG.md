# @xmob/vite-plugin

## 0.1.9

### Patch Changes

- 75291df: Breaking change. Remove `@inject.model` and class dependency metadata. Declare local shared services with `inject.scoped(Service, ...args)` inside an ordinary model, and read them from descendants with `inject.get(Service)`. Select a parent injector or register explicit local providers at the composition site with `component(Model, view, { injector, providers })` or `createModel(Model, props, { injector, providers })`, before model construction. Fresh models created through `inject`, `inject.factory` and `inject.lazy` continue to own their child scope. The model CLI now generates a plain class.

## 0.1.8

### Patch Changes

- 13ee7f6: Keep MobX compatibility aliases active inside dependencies on Vitest 4.0. This fixes invalid annotations when a dependency calls `makeObservable` with an action from the app.

## 0.1.7

### Patch Changes

- 793625f: Breaking change. `inject(Class, ...args)` now creates a fresh model owned by the current injector. Capture `inject.factory(Class)` or `inject.lazy(() => import('./form'))` to create models later, including after `await`. Each call has its own lifetime and supports early cleanup with `using`.

  Use `inject.scoped(Class)` for one service per injector and `inject.singleton(Class)` for one per application root. Migrate existing lookups to `inject.get(token)` or `inject.optional(token)`, including in nested React and Solid views. Replace `inject(DestroyRef)` with `inject.get(Injector)` for manual cleanup. Upgrade the core, renderer and Vite plugin together.

  Declare typed keys with `inject.token<T>(description)` or share a key across independent bundles with `inject.token.shared<T>(id)`. Both work with existing providers and require no active injector.

  Configure model dependencies with `@inject.model({ injector: root, providers: [Cart] })`. Editors suggest both fields, and you can omit either one. Each instance gets its own local providers. Tests can override either option with `createModel`.

  The third argument of `component` accepts only `fallback`. React and Solid support `component(Model, view, { fallback: Loader })`. The placeholder receives the component props during SSR and hydration. The model starts after client mount.

- a58888c: Add automatic tracking for Vue 3.5. With `@xmob/vue` installed, `xmob()` detects the Vue plugin and tracks observable reads in templates, `computed`, `watch` getters and `watchEffect`.

## 0.1.6

### Patch Changes

- fe06c0c: При `compat: true` или подмене `mobx` через список `compat` плагин поддерживает старый вызов декораторов с объектом и именем поля. Вызов `makeObservable(this)` применяет аннотации экземпляра и прототипа. Без подмены `mobx` код совместимости в сборку не попадает.
- 9886529: Keep React hooks out of JSX helpers and track their calling components, including lists rendered with named callbacks. Mark ambiguous helpers with `/** @xmob-helper */` when only other files call them. Speed up React transforms by skipping scope analysis for isolated views and files with no component candidates.

## 0.1.5

### Patch Changes

- 21364af: Run leading side-effect imports such as `import './polyfills'` before loading the Solid adapter. Tracking still starts before the first value import and the JSX module body.

## 0.1.4

### Patch Changes

- 4be2de1: Apply opt-in MobX aliases through nested dependencies in SSR and Vitest. Keep existing imports during migration with `xmob({ compat: ['mobx', 'mobx-solid'] })` or the React equivalent.
- 2e1f050: Skip unrelated modules before invoking Vite hooks, load the transformer on demand, and analyze components and constructor tasks in a single pass. Alias-only configurations no longer register module hooks.

## 0.1.3

### Patch Changes

- d9b76b8: Read the nearest component model or provider with `inject(Token)` directly in a React or Solid JSX function. Update the core, Vite plugin and your framework adapter together. The function shares its enclosing model's lifetime and subscriptions start only after the view commits.
- 00a93e9: Breaking change before 1.0. Remove the `@xmob/core/signals` entry point. Use observable fields, `observable.box` or `refBox` for state, `computed(...).get()` for derived values and `transaction` to group writes. Replace scoped effects with `autorun(({ onCleanup }) => ...)` and call the returned disposer to stop early. The effect callback of `reaction` also accepts `onCleanup` in its third argument.

  Subscriptions now follow the current injector and wait for model activation. Queries and routing use the main core entry point. The shared graph and injection context changed. Upgrade all xmob packages together and rebuild independently bundled microfrontends.

  The undocumented MobX hooks `$mobx`, `_getGlobalState` and `_isComputingDerivation` are now limited to the opt-in `mobx` alias.

## 0.1.2

### Patch Changes

- 328ec83: Import dependency injection APIs and types alongside stores from `@xmob/core`. The existing `@xmob/core/di` entry point shares the same implementation and remains supported. The Vite `mobx` alias keeps its previous store exports so dynamic lookups can still exclude DI from the bundle.

## 0.1.1

### Patch Changes

- bb8ff57: Add npm installation commands and Vite setup examples to the package READMEs. Runtime behavior is unchanged.

## 0.1.0

### Minor Changes

- Detect React and Solid, enable JSX tracking and defer standalone model requests and timers until mount in Vite 6, 7 and 8.
