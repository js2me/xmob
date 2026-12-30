---
'@xmob/core': patch
'@xmob/chrome-extension': patch
---

Track replacements of function-valued fields in auto-observable classes and records. Infer actions and flows when storing callbacks in deep observable values. DevTools keeps those actions and flows callable and traces replacement handlers.

Support large observable array replacements without spreading the input into function arguments. Reuse subscriptions when a reaction repeats or reorders its reads.
