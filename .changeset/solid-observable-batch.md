---
'@xmob/core': patch
'@xmob/solid': patch
---

Batch Solid updates from the same xmob action. A parent can now dispose its child before an effect reads cleared props, and consumers of multiple memos see the updated values together.
