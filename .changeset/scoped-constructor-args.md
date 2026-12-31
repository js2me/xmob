---
'@xmob/core': patch
---

Pass typed constructor arguments to `inject.scoped(Class, ...args)`, including generic classes and constructors with zero-argument overloads. The first local registration uses those arguments; existing providers and subsequent lookups reuse the same scoped service, with its normal mount and cleanup lifecycle.
