# @xmob/vite-plugin

## 0.1.2

### Patch Changes

- 328ec83: Import dependency injection APIs and types alongside stores from `@xmob/core`. The existing `@xmob/core/di` entry point shares the same implementation and remains supported. The Vite `mobx` alias keeps its previous store exports so dynamic lookups can still exclude DI from the bundle.

## 0.1.1

### Patch Changes

- bb8ff57: Add npm installation commands and Vite setup examples to the package READMEs. Runtime behavior is unchanged.

## 0.1.0

### Minor Changes

- Detect React and Solid, enable JSX tracking and defer standalone model requests and timers until mount in Vite 6, 7 and 8.
