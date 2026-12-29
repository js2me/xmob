# transaction

`transaction<T>(fn: () => T, context?): T` groups writes and keeps tracking reads. It runs `fn` immediately, passes `context` as `this` and returns the result.

```ts
import { autorun, observable, transaction } from '@xmob/core';

const point = observable({ x: 0, y: 0 });
const stop = autorun(() => {
  const sum = transaction(() => point.x + point.y);
  console.log(sum); // 0, then 5
});

transaction(() => {
  point.x = 2;
  point.y = 3;
});
stop();
```

## Tracking and reaction timing {#tracking-and-timing}

An outer [`autorun`](autorun.md) tracks reads inside `transaction`. Wrapping those reads in `action` would exclude them from tracking.

Nested transactions share a batch. Reactions run after the outermost transaction ends. Inside the batch, [computed values](computed.md#cache-lifetime) can reuse earlier results.

A write is visible immediately and survives an exception. The batch ends as soon as `fn` returns, even if it returns a promise.

A transaction still respects [warnings for writes outside actions](configure.md). To mark the update as an action and skip tracking its reads, call [`runInAction`](run-in-action.md).
