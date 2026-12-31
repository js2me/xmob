---
'@xmob/core': patch
'@xmob/react': patch
'@xmob/solid': patch
'@xmob/vite-plugin': patch
---

Breaking change. Remove `@inject.model` and class dependency metadata. Declare local shared services with `inject.scoped(Service, ...args)` inside an ordinary model, and read them from descendants with `inject.get(Service)`. Select a parent injector or register explicit local providers at the composition site with `component(Model, view, { injector, providers })` or `createModel(Model, props, { injector, providers })`, before model construction. Fresh models created through `inject`, `inject.factory` and `inject.lazy` continue to own their child scope. The model CLI now generates a plain class.
