---
'@xmob/core': patch
---

Speed up standalone and cached computed reads. Support `context` for computed getters and setters and respect map insertion order in structural and shallow comparisons.

Avoid evaluating a discarded branch after a direct change. Align map observation hooks, array index equality and inferred action binding with MobX. Track a single array read for `findLastIndex` and skip value invalidation when only the order of map entries changes.

Box comparers continue to receive the original input before conversion so rejected writes skip deep conversion.
