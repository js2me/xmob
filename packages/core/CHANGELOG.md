# @xmob/core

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
