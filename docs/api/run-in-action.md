# runInAction

`runInAction<T>(fn: () => T): T` calls `fn` once, right away, as an [action](action.md). It returns whatever `fn` returns.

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

Inside `fn`, you can read the new title immediately. That’s why `runInAction` returns the length of `Changes`, which is `7`. The `autorun` callback prints the title together with the new status `ready`.

## When the changes become visible {#timing}

Inside `fn` you can read each new value as soon as you write it. Those reads are [untracked](untracked.md). Reactions wait for the outermost batch to finish. An exception leaves earlier writes in place.

An async function returns a promise when it reaches `await`. At that point the action ends. Wait for the result first, then call `runInAction` around the writes. See [how to handle loading and errors](/actions.md#update-after-an-await).

## Other ways to group writes {#related-calls}

- [`action(fn)`](action.md) returns a function you can call later. Each call groups writes and skips tracking reads inside `fn`.
- [`transaction(fn)`](transaction.md) runs now and keeps tracking reads for the caller.
