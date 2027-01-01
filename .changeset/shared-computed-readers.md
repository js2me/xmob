---
'@xmob/core': patch
---

An isolated write can now skip subscriber traversal when a shared computed value stays equal. Batched writes keep their existing lazy evaluation and subscriber order.
