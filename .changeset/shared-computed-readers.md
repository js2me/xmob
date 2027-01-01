---
'@xmob/core': patch
---

Reactions reuse their first dependency link when several readers share a source. An isolated write can skip subscriber traversal when a computed value stays equal. Batched writes keep their lazy evaluation and subscriber order.

Import `subscribe` from `@xmob/core/subscribe` to receive the current value of one box or computed and subsequent updates. Subscribers share a single read per update. Reads inside a listener do not create dependencies. Call the returned disposer to unsubscribe.
