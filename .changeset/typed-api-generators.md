---
'@xmob/core': patch
'@xmob/queries': patch
'@xmob/queries-api': minor
---

Core now installs the `xmob` CLI. Run `xmob generate api` with `@xmob/queries-api` and `swagger-typescript-api` to generate typed HTTP endpoints from OpenAPI. The new package connects requests to xmob dependency injection, queries and mutations, with optional Zod validation and Vitest and MSW helpers.

Use `infiniteQuery` in `@xmob/queries` or `endpoint.toInfiniteQuery()` to fetch pages in both directions, limit the retained window and refresh pages through the shared query cache.
