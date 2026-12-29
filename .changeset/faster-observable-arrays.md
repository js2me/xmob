---
'@xmob/core': patch
---

Speed up `shift()` on ordinary observable arrays by moving existing values in one operation. Keep custom array factories, index getters and overridden methods on the proxy so moved objects stay observable. Track a single array read for `some`, `every`, `findIndex` and `findLast` while keeping individual observable fields read by callbacks reactive.

Speed up structural and shallow comparisons by checking keys and values in a single loop. Skip cycle tracking for primitives and identical references.

Run synchronous reactions directly and avoid copying the pending queue when it contains just one reaction.

Raise the full core gzip budget by 20 bytes to 6,676 bytes. Framework and internal reference box budgets stay unchanged.
