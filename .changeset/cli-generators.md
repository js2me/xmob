---
'@xmob/core': patch
'@xmob/queries-api': patch
---

Run `xmob generate component UserCard` to create a React or Solid component and its view model, or `xmob generate model Session` for a standalone class. Both commands ship with core and preserve existing files. Use `@inject.model()` with no arguments to start with the default model settings.

Core now packages the OpenAPI generator alongside the other CLI commands. Keep importing `defineConfig` and `generateApi` from `@xmob/queries-api/cli`. This adapter resolves the optional Swagger and Zod dependencies.
