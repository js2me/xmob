# @xmob/core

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
