# Actions and async code {#actions-and-async-work}

Group related writes in an [action](api/action.md) so reactions never see intermediate values.

## What a reaction sees {#batch-writes}

The `review.total` field holds the number of files and `review.done` counts the ones you’ve reviewed. Update both counters in one call to `runInAction`.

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

Initially, `autorun` prints `0 0`. Inside the action, `finish` already sees the new `review.total` and sets `review.done` to `4`. When `runInAction` finishes, `autorun` prints `4 4`. You never see the intermediate pair `0 4`.

Code inside the action sees each write immediately. Reactions wait for the outermost action to finish. An exception won’t roll back earlier writes.

You can read a [computed value](computed.md#when-the-cache-is-shared) several times within the action and reuse the result. Change one of its inputs and the next read picks up the change immediately.

| API                                                 | When to use it                                                                     |
| --------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [`action(fn)` or `action(name, fn)`](api/action.md) | Wrap a function you’ll call again. Its reads won’t add dependencies to the caller. |
| [`runInAction(fn)`](api/run-in-action.md)           | Make a few changes now and get the return value of `fn`.                           |
| [`transaction(fn)`](api/transaction.md)             | Group writes and keep tracking reads in the caller.                                |
| [`untracked(fn)`](api/untracked.md)                 | Read a value once without subscribing to it.                                       |
| [`action.bound`](api/action.md#action-bound)        | Pass a method as an event handler and keep its `this`.                             |

A reaction that calls a function wrapped in `action` doesn’t subscribe to the fields that function reads. For methods inferred by [`makeAutoObservable`](api/make-auto-observable.md), the caller matters. A click handler runs the method as an action. A computed getter tracks the fields the method reads.

## What changes after await {#update-after-an-await}

An async action ends at the first `await`. Use `runInAction` to group writes after each `await`.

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

On success, reactions see the new list together with the `ready` status. On failure, the status changes to `error` and the previous list stays in place.

Call `loadFiles` twice and the first request may finish last, overwriting newer data. [Cancel the previous request when the prop changes](reactions.md#restart-work-when-inputs-change) and check `signal.aborted` before updating the list.

## Cancel a request with flow {#cancel-a-flow}

Wrap a generator in [`flow`](api/flow.md) to make the operation cancellable. Here `load(url)` returns a promise with a `cancel()` method. Each time the generator resumes after `yield`, xmob starts a new action.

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

Save the function returned by `start(url)` with `const cancel = start(url)`. Call `cancel()` to stop loading.

xmob calls `cancel()` on the value at `yield` if it has that method, then runs the synchronous part of `finally`. A `fetch` promise has no `cancel()`, so the example calls `controller.abort()` in `finally` and resets `state.busy`.

The `request` promise rejects with `FlowCancellationError`. Use `isFlowCancellationError` to distinguish cancellation from a failed request.

Use [`flow.bound`](api/flow.md#flow-bound) on a class method to keep `this`. If TypeScript still sees the generator’s original return type, [`flowResult(model.load())`](api/flow.md#flowresult) gives you the type of the cancellable promise.

## Find writes outside actions {#check-action-boundaries}

During development, [`configure({ enforceActions: 'observed' })`](api/configure.md) warns when you change a field with subscribers outside an action. Choose `'always'` to include fields without subscribers. The default is `'never'`. The write goes through in every mode. Production builds skip the warnings. For example, changing `review.total` directly while `autorun` tracks it prints `Use action` in the console.

This setting applies to the whole runtime. If a test changes it, restore the previous value afterwards.
