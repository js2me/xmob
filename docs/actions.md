# Actions and async code {#actions-and-async-work}

Updating a progress counter takes two writes here. First set the total to four, then mark all four files as done. Wrap both writes in an [action](api/action.md) so the UI can go straight from 0 of 0 to 4 of 4.

## What a reaction sees {#batch-writes}

```ts
import { action, autorun, observable, runInAction } from '@xmob/core';

const review = observable({ done: 0, total: 0 });
const stop = autorun(() => console.log(review.done, review.total));
const finish = action(() => {
  review.done = review.total;
});

runInAction(() => {
  review.total = 4;
  finish();
});
stop();
```

`autorun` prints `0 0` and then `4 4`. Inside `finish`, `review.total` is already `4`. The reaction waits until the outer `runInAction` returns. If the code throws halfway through, any writes it made still stand.

You can read a [computed value](computed.md#when-the-cache-is-shared) several times within the action and reuse the result. Change one of its inputs and the next read picks up the change immediately.

| API                                                 | When to use it                                                                     |
| --------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [`action(fn)` or `action(name, fn)`](api/action.md) | Wrap a function you’ll call again. Its reads won’t add dependencies to the caller. |
| [`runInAction(fn)`](api/run-in-action.md)           | Make a few changes now and get the return value of `fn`.                           |
| [`transaction(fn)`](api/transaction.md)             | Group writes and keep tracking reads in the caller.                                |
| [`untracked(fn)`](api/untracked.md)                 | Read a value once without subscribing to it.                                       |
| [`action.bound`](api/action.md#action-bound)        | Pass a method as an event handler and keep its `this`.                             |

`makeAutoObservable` adapts to the caller. A method called from a click handler runs as an action. Call it from a computed getter and xmob tracks the fields it reads for that getter.

## What changes after await {#update-after-an-await}

An async function returns a promise as soon as it reaches `await`. That ends the current action. In `loadFiles` we can show `loading` straight away, then update the file list and `ready` status together when the response arrives.

```ts
import { observable, runInAction } from '@xmob/core';

const review = observable({ files: [] as string[], status: 'idle' });

export async function loadFiles(load: () => Promise<string[]>) {
  runInAction(() => {
    review.status = 'loading';
  });
  try {
    const files = await load();
    runInAction(() => {
      review.files = files;
      review.status = 'ready';
    });
  } catch (error) {
    runInAction(() => {
      review.status = 'error';
    });
    throw error;
  }
}
```

If the file list depends on a prop, the previous request may finish last. [Cancel it when the prop changes](reactions.md#restart-work-when-inputs-change) and check the signal before writing the result.

## Cancel a request with flow {#cancel-a-flow}

Wrap a synchronous generator in [`flow`](api/flow.md) to get a function that returns a cancellable promise. xmob runs each step as an action, including the code that resumes after `yield`.

```ts
import { flow, isFlowCancellationError, observable } from '@xmob/core';

const state = observable({ text: '', busy: false });

const load = flow(function* (url: string): Generator<Promise<string>, void, string> {
  const controller = new AbortController();
  state.busy = true;
  try {
    state.text = yield fetch(url, { signal: controller.signal }).then((res) => res.text());
  } finally {
    controller.abort();
    state.busy = false;
  }
});

export function start(url: string) {
  const request = load(url);
  request.catch((error) => {
    if (!isFlowCancellationError(error)) console.error(error);
  });
  return () => request.cancel();
}
```

Calling the function returned by `start` cancels the flow. xmob calls `cancel()` on the value at `yield` if it has that method, runs the generator’s synchronous `finally` block and rejects the promise with `FlowCancellationError`. A `fetch` promise has no `cancel()`, so `finally` calls `controller.abort()` to stop the HTTP request.

For a class method you can specify `flow.bound` to keep `this`. If TypeScript still sees the generator’s original return type, `flowResult(model.load())` gives you the type of the cancellable promise.

## Find writes outside actions {#check-action-boundaries}

During development, [`configure({ enforceActions: 'observed' })`](api/configure.md) warns when you change a field with subscribers outside an action. Choose `'always'` to include fields without subscribers. The default is `'never'`. The write goes through in every mode. Production builds skip the warnings.

This setting applies to the whole runtime. If a test changes it, restore the previous value afterwards.
