---
'@xmob/vite-plugin': patch
---

Skip unrelated modules before invoking Vite hooks, load the transformer on demand, and analyze components and constructor tasks in a single pass. Alias-only configurations no longer register module hooks.
