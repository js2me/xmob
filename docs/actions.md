# Actions and async work

Use an [action](api/action.md) for a change that involves several writes. Readers see the final values when the outermost action finishes. The writes themselves take effect immediately, even if a later statement throws.

## Batch writes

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

The output is `0 0` followed by `4 4`. The nested call to `finish` runs inside the outer batch. An action does not roll back writes on failure.

Repeated reads of a [computed value](computed.md#when-the-cache-is-shared) share one cached result throughout the batch. A read after a write sees the updated value, even before the action finishes.

| API                                                 | Use                                                                     |
| --------------------------------------------------- | ----------------------------------------------------------------------- |
| [`action(fn)` or `action(name, fn)`](api/action.md) | Reuse a function that batches writes and leaves its own reads untracked |
| [`runInAction(fn)`](api/run-in-action.md)           | Execute a batch immediately and return the result                       |
| [`transaction(fn)`](api/transaction.md)             | Batch writes while preserving the current tracking context              |
| [`untracked(fn)`](api/untracked.md)                 | Read values without subscribing to them                                 |
| [`action.bound`](api/action.md#action-bound)        | Bind a class method to its instance and run it as an action             |

Methods instrumented by `makeAutoObservable` act as actions when invoked by an event. When called inside a tracked read they keep dependency tracking, so a helper method can read other fields for a getter.

## Update after an await

An action ends when its synchronous function returns. Group any related writes after an `await` in another action.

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

For requests tied to changing props, cancel the previous request and check the signal before applying results. See [reactions and cleanup](reactions.md#restart-work-when-inputs-change).

## Cancel a flow

[`flow`](api/flow.md) turns a synchronous generator into a function returning a cancellable promise. Each step, including the step after a `yield`, runs as an action.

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

Cancellation calls `cancel()` on the yielded value if present, enters the generator's synchronous `finally` block and rejects with `FlowCancellationError`. A native fetch promise has no `cancel()` method. The explicit controller in this example aborts the request.

Use `flow.bound` for an explicitly annotated method. When TypeScript sees the original generator signature on an instrumented class, `flowResult(model.load())` exposes the cancellable promise type.

## Check action boundaries

In development, [`configure({ enforceActions: 'observed' })`](api/configure.md) warns about writes to observed state outside actions. Use `'always'` to warn even for unobserved state. The default is `'never'`. This setting affects the shared runtime, so restore it after tests. Production builds omit these warnings. Both modes apply the write.
