---
'@xmob/core': patch
---

Register lazy local class providers with `inject.provide(Class, ...args)`. The constructor arguments are inferred, the service is created on its first lookup, existing providers keep precedence, and the normal scoped mount and disposal lifecycle is preserved.
