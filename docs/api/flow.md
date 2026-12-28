# flow

`flow(generator)` turns a synchronous generator into a function that returns a `CancellablePromise<T>`. Each step runs in its own [action](action.md), including the code that resumes after `yield`.

In this example `load` marks the page as busy before it waits. Once the title arrives, the next action saves it and clears `busy`. The promise resolves to the number of characters in the title.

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

The generator receives the arguments and `this` from the call. If a promise passed to `yield` resolves, its value becomes the result of that expression. If it rejects, the generator gets an exception at `yield`. A `return` value of type `T` resolves the outer promise. An uncaught error rejects it.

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

## flow.bound

[`makeAutoObservable`](make-auto-observable.md) recognizes synchronous generator methods automatically. If you pass a method as a callback, use `flow.bound` in the [annotation map](make-observable.md#annotations) or `@flowBound` on the method to keep its original `this`. With `@flow`, `this` depends on the call.

## flowResult

TypeScript can still see a generator method where xmob has already installed a flow. Wrap the call in `flowResult(result)` to get the `CancellablePromise<T>` type. At runtime `flowResult` returns exactly what you passed in, so the method must already be a flow.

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
