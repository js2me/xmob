---
'@xmob/core': patch
---

Run plain synchronous `autorun` callbacks directly during reaction tracking. Each subscription still tracks its own inputs, runs cleanup before the next callback and can be disposed independently.

Production errors use `xmob #<id>`. Look up the number in the [error reference](https://js2me.github.io/xmob/errors/). Development errors keep their descriptions and guide URLs. Cancellation and timeout messages are unchanged.
