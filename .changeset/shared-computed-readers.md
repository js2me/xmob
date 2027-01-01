---
'@xmob/core': patch
---

Reactions reuse their first dependency link when several readers share a source. An isolated write can skip subscriber traversal when a computed value stays equal. Batched writes keep their lazy evaluation and subscriber order.
