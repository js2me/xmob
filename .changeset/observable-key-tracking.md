---
'@xmob/core': patch
---

Run first-observer hooks before computing the initial value. Track missing object fields and membership checks by key. Keep unchanged map lookups subscribed without rerunning them when `replace()` updates or reorders other entries.

Production builds use short [error codes](https://github.com/js2me/xmob/blob/main/docs/testing.md#production-error-codes) and omit `enforceActions` warnings. Development builds keep the detailed diagnostics. Cancellation and timeout messages are unchanged.
