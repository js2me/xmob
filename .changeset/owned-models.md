---
'@xmob/core': patch
'@xmob/react': patch
'@xmob/solid': patch
'@xmob/vite-plugin': patch
---

Breaking change. `inject(Class, ...args)` now creates a fresh model owned by the current injector. Capture `inject.factory(Class)` or `inject.lazy(() => import('./form'))` to create models later, including after `await`. Each call has its own lifetime and supports early cleanup with `using`.

Use `inject.scoped(Class)` for one service per injector and `inject.singleton(Class)` for one per application root. Migrate existing lookups to `inject.get(token)` or `inject.optional(token)`, including in nested React and Solid views. Replace `inject(DestroyRef)` with `inject.get(Injector)` for manual cleanup. Upgrade the core, renderer and Vite plugin together.

Declare typed keys with `inject.token<T>(description)` or share a key across independent bundles with `inject.token.shared<T>(id)`. Both work with existing providers and require no active injector.

Configure model dependencies with `@inject.model({ injector: root, providers: [Cart] })`. Editors suggest both fields, and you can omit either one. Each instance gets its own local providers. Tests can override either option with `createModel`.

The third argument of `component` accepts only `fallback`. React and Solid support `component(Model, view, { fallback: Loader })`. The placeholder receives the component props during SSR and hydration. The model starts after client mount.
