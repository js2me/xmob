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

[`autorun`](autorun.md) tracks `point.x` and `point.y` even though it reads them inside a `transaction`. Computing the sum inside `runInAction` would skip those subscriptions.

In the second transaction, the new `point.x` is available immediately. The reaction waits until both coordinates change and prints `5`, skipping the intermediate sum `2`.

Nested transactions share a batch. Reactions run after the outermost transaction ends. Inside the batch, [computed values](computed.md#cache-lifetime) can reuse earlier results.

A write is visible immediately and survives an exception. The batch ends as soon as `fn` returns, even if it returns a promise.

With [`enforceActions: 'always'`](configure.md), development builds print `Use action` for each of the two writes. To update both coordinates without warnings, replace the second transaction with [`runInAction`](run-in-action.md).
