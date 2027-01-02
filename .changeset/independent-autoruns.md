---
'@xmob/core': patch
---

Synchronous reactions without an active owner reuse the current transaction directly. Delayed callbacks still start a transaction when needed, and scoped reactions keep their injection context.
