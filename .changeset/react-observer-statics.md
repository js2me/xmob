---
'@xmob/react': patch
---

Preserve static properties such as `Dialog.Body` when wrapping function components or `forwardRef` components with `observer`. This also fixes compound components imported through the `mobx-react-lite` compatibility alias.
