---
'@xmob/core': patch
---

Speed up `shift()` on observable arrays by moving existing values in one operation. Track a single array read for `some`, `every`, `findIndex` and `findLast` while keeping individual observable fields read by callbacks reactive.

Speed up structural and shallow comparisons by checking keys and values in a single loop. Skip cycle tracking for primitives and identical references.

Run synchronous reactions directly and avoid copying the pending queue when it contains just one reaction.
