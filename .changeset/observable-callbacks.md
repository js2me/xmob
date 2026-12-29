---
'@xmob/core': patch
---

Preserve enumerable callback fields when spreading observable objects or copying them with `Object.assign`. Prototype methods and fields explicitly annotated as actions or flows stay out of the copy.
