---
'@xmob/core': patch
'@xmob/react': patch
'@xmob/solid': patch
'@xmob/vite-plugin': patch
---

Read the nearest component model or provider with `inject(Token)` directly in a React or Solid JSX function. Update the core, Vite plugin and your framework adapter together. The function shares its enclosing model's lifetime and subscriptions start only after the view commits.
