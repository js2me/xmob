# flow

`flow(generator)` turns a synchronous generator into a function that returns a `CancellablePromise<T>`. Each step runs in its own [action](action.md), including the code that resumes after `yield`.

Here `load` sets `page.busy` before loading the title. The `finally` block clears it on success, failure or cancellation.

```ts
import { flow, observable } from '@xmob/core';

const page = observable({ title: '', busy: false });
const load = flow(function* (
  source: Promise<string>,
): Generator<Promise<string>, number, string> {
  page.busy = true;
  try {
    page.title = yield source;
    return page.title.length;
  } finally {
    page.busy = false;
  }
});

const length = await load(Promise.resolve('Docs'));
console.log(length, page.title, page.busy); // 4 Docs false
```

## How yield and return work {#parameters-and-result}

The generator receives the arguments and `this` from the call to `load`. When `source` resolves to `'Docs'`, the result of `yield source` becomes `page.title`. The generator returns the title length, so `await load(...)` gives you `4`.

If `source` rejects, xmob throws the error at `yield` inside the generator. An uncaught error rejects the promise returned by `load(...)`.

## Cancel a pending flow {#cancellation}

Call `cancel()` on the promise returned by the flow. xmob calls `cancel()` on the current yielded value if it has that method, runs the synchronous part of `finally` and rejects the promise with `FlowCancellationError`. To stop a native `fetch` request, give it an [`AbortController`](/actions.md#cancel-a-flow) as well.

```ts
import { flow, isFlowCancellationError } from '@xmob/core';

const load = flow(function* () {
  yield Promise.resolve();
  return 'done';
});

const request = load();
request.cancel();
try {
  await request;
} catch (error) {
  if (!isFlowCancellationError(error)) throw error;
  console.log('Cancelled');
}
```

In this example, cancelling the `request` returned by `load()` triggers the rejection handler. It uses `isFlowCancellationError` to recognize the error and print `Cancelled`.

## flow.bound

[`makeAutoObservable`](make-auto-observable.md) recognizes synchronous generator methods automatically. If you pass a method as a callback, use `flow.bound` in the [annotation map](make-observable.md#annotations) or `@flowBound` on the method to keep its original `this`. With `@flow`, `this` depends on the call.

## flowResult

Here `makeAutoObservable` applies `flow` to `load`. The runtime returns a promise, but TypeScript infers a generator from `*load()`. Use `flowResult` to get the `CancellablePromise<T>` type. At runtime it returns its argument unchanged.

```ts
import { flowResult, makeAutoObservable } from '@xmob/core';

class Tasks {
  constructor() {
    makeAutoObservable(this);
  }

  *load() {
    yield Promise.resolve();
    return 3;
  }
}

const request = flowResult(new Tasks().load());
console.log(await request); // 3
```
