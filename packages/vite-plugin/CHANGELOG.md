# @xmob/vite-plugin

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
