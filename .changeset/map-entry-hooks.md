---
'@xmob/core': patch
---

Allow `getAtom`, `onBecomeObserved` and `onBecomeUnobserved` to target an existing map entry before its first read. A reader waiting for a missing key now starts observing the value when it arrives, so a cache can cancel eviction. Hooks survive resubscriptions and value updates until the entry is deleted.
