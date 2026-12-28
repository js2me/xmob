# runInAction

`runInAction<T>(fn: () => T): T` runs `fn` immediately as an [action](action.md) and returns its result. Use it for a single update, especially after an `await`.

```ts
import { autorun, observable, runInAction } from '@xmob/core';

const page = observable({ status: 'loading', title: '' });
const stop = autorun(() => console.log(page.status, page.title));

const title = await Promise.resolve('Changes');
const length = runInAction(() => {
  page.title = title;
  page.status = 'ready';
  return page.title.length;
}); // one update, "ready Changes"

stop();
console.log(length); // 7
```

## Timing

Reads in `fn` are [untracked](untracked.md). Each write is visible to subsequent reads. Reactions wait until the outermost batch finishes. If `fn` throws, its earlier writes still apply.

An async callback returns a promise at its first suspension. Put `runInAction` around the writes **after** awaiting a result. For a longer example with loading and error states, see [Update after an await](/actions.md#update-after-an-await).

## Related calls

- [`action(fn)`](action.md) returns a function for repeated calls. Each call batches writes and disables tracking of its own reads.
- [`transaction(fn)`](transaction.md) runs immediately and keeps the caller's reads tracked.
