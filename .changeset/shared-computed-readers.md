---
'@xmob/core': patch
---

Skip subscriber traversal when an isolated write leaves a shared computed value unchanged. Batched writes keep their existing lazy evaluation and subscriber order.
