---
'@xmob/vite-plugin': patch
---

Keep MobX compatibility aliases active inside dependencies on Vitest 4.0. This fixes invalid annotations when a dependency calls `makeObservable` with an action from the app.
