# flow

`flow(generator)` wraps a synchronous generator. Calling the wrapper returns a `CancellablePromise<T>`, where `T` is the generator's return type. Each step, including a resumption after `yield`, runs in a separate [action](action.md).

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

## Parameters and result

The wrapper forwards its arguments and receiver to the generator. A yielded promise supplies the value of the `yield` expression when it resolves. A rejection throws into the generator. The returned promise resolves to the generator's return value or rejects with an uncaught error.

## Cancellation

Call `cancel()` on a pending result. xmob calls `cancel()` on the current yielded value if available, runs the generator's synchronous `finally` block and rejects with `FlowCancellationError`. A native fetch needs its own [`AbortController`](/actions.md#cancel-a-flow).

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

[`makeAutoObservable`](make-auto-observable.md) infers synchronous generator methods as flows. Use `flow.bound` in an [annotation map](make-observable.md#annotations) or `@flowBound` on a method to preserve `this` when passing the method as a callback. `@flow` leaves the receiver dynamic.

## flowResult

`flowResult(result)` exposes the `CancellablePromise<T>` type when TypeScript still sees the method's original generator signature. It returns the argument unchanged, so the method must already be a flow.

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
