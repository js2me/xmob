---
'@xmob/routing': patch
---

Breaking change before 1.0. Replace the built-in `codecs` and `QueryCodec` exports with optional Zod 4.1.1+ support. Pass a map of Zod fields or a `z.object(...)` to a route’s `query` option. Use `query.param('page', z.coerce.number().catch(1))` for a typed field. Routes and raw fields such as `query.param('page')` work without installing Zod.
