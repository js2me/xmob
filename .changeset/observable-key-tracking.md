---
'@xmob/core': patch
---

Run first-observer hooks before computing the initial value. Track missing object fields and membership checks by key. Keep unchanged map lookups subscribed without rerunning them when `replace()` updates or reorders other entries.

Production builds use short [error codes](https://js2me.github.io/xmob/errors/) and omit `enforceActions` warnings. Development builds keep the detailed diagnostics. Both modes link to the specific error page with a reproduction, a fix and AI prompts for diagnosis and repair. Cancellation and timeout messages are unchanged.
