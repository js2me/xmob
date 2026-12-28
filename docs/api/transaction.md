# transaction

`transaction<T>(fn: () => T, context?): T` batches writes while preserving the current tracking context. It calls `fn` immediately with `context` as `this` and returns its result.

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

## Tracking and timing

The reads of `x` and `y` above belong to the surrounding [`autorun`](autorun.md). Nested transactions share the outer batch. Readers run after it finishes, and [computed values](computed.md#cache-lifetime) can reuse results within it.

Writes take effect immediately and survive exceptions. The batch ends when the callback returns, even when it returns a promise.

A transaction leaves [action checks](configure.md) in effect. To mark a write as an action and exclude its reads from tracking, use [`runInAction`](run-in-action.md).
