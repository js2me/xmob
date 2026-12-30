---
'@xmob/chrome-extension': patch
---

Show actions, writes to observed values and queued reactions in Activity on production pages using the xmob v4 graph. The extension shares one recorder between the visible side panel and xmob DevTools tab and removes it when both close. No application rebuild is needed.

Keep recording through long synchronous actions. When you return to the same document in DevTools, watches still follow the original Map and Set keys, and pending method calls show their result or error.
