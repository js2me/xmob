---
'@xmob/vite-plugin': patch
---

Keep React hooks out of JSX helpers such as `Heading(text: string)` and locally called render functions. Track the component returning a helper's JSX, including named callbacks passed to `map` or `flatMap`.
