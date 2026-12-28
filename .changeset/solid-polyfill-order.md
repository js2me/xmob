---
'@xmob/vite-plugin': patch
---

Run leading side-effect imports such as `import './polyfills'` before loading the Solid adapter. Tracking still starts before the first value import and the JSX module body.
