---
'@xmob/core': patch
'@xmob/queries': patch
'@xmob/queries-api': patch
'@xmob/routing': patch
---

Remove the public `refBox` export. Import `observable` from `@xmob/core` and replace `refBox(value)` with `observable.box(value, { deep: false })` to preserve object identity. The `.get()` and `.set(next)` calls stay the same.

Upgrade `@xmob/queries`, `@xmob/queries-api` and `@xmob/routing` together with core if you use them. These packages now use an internal helper to keep collection conversion out of their bundles.
