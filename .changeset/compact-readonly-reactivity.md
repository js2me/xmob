---
'@xmob/core': patch
'@xmob/react': patch
'@xmob/solid': patch
'@xmob/chrome-extension': patch
---

Use a new embedded graph revision with readonly diagnostic snapshots of reaction sources and atom observers, keeping ordinary reads, iteration and stable atom identities. Update React and Solid tracking, reduce snapshot and reference-box overhead, and preserve deferred cleanup ordering. The Chrome inspector understands both the previous and current graph markers; applications must upgrade embedded core copies together because mixed old and new graph revisions are unsupported.
