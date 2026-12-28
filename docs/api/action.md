# action

`action(fn)` returns a reusable function that batches writes. Its own reads do not add dependencies to the caller.

```ts
import { action, autorun, observable } from '@xmob/core';

const range = observable({ start: 0, end: 5 });
const move = action((by: number) => {
  range.start += by;
  range.end += by;
  return range.end;
});

const stop = autorun(() => console.log(range.start, range.end)); // 0 5
move(2); // 2 7
stop();
```

## Signatures

- `action(fn)` and `action(name, fn)` preserve the parameters and return type of `fn`. The optional name is accepted for MobX compatibility.
- `@action` and `@action(name)` wrap a method. `action` is also a [member annotation](make-observable.md#annotations).
- [`isAction(fn)`](is-observable.md#functions) checks whether a function is wrapped.

Calling the wrapper runs `fn` immediately. Readers see the final state when the outermost batch finishes. Writes take effect even if `fn` throws. An `await` ends the synchronous batch. Use [`runInAction`](run-in-action.md) for the next set of writes or [`flow`](flow.md) for a sequence of steps.

## action.bound

An ordinary action uses the receiver of the call. Use `action.bound` or its named export `actionBound` to keep the instance when passing a method as a callback.

```ts
import { action, makeObservable, observable } from '@xmob/core';

class Counter {
  count = 0;

  constructor() {
    makeObservable(this, { count: observable, increment: action.bound });
  }

  increment() {
    this.count++;
  }
}

const counter = new Counter();
const increment = counter.increment;
increment();
console.log(counter.count); // 1
```

For [standard decorators](/stores.md#standard-decorators), write `@actionBound` on the method. To bind all inferred methods, use [`makeAutoObservable`](make-auto-observable.md) with `autoBind: true`.
