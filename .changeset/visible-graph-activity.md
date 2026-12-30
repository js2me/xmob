---
'@xmob/chrome-extension': patch
---

Show actions, writes to observed values and queued reactions in Activity on production pages using the xmob v4 graph. The extension shares one recorder between the visible side panel and xmob DevTools tab and removes it when both close. No application rebuild is needed.

Keep recording through long synchronous actions, including methods called from DevTools. When you return to the same document, watches still follow the original Map and Set keys, unchanged fields keep their drafts, and pending method calls show their result or error.

Stop recording if the last panel closes unexpectedly, even when the inspected app has paused its timers.
