---
'@xmob/core': patch
---

Preserve setters without getters as actions in `makeAutoObservable`, `observable` and `extendObservable`. Assignments now run the setter on every write and batch its changes, matching MobX.
