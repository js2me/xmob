# action

`action(fn)` wraps a function you can call repeatedly. Each call groups its writes and keeps its reads out of the caller’s dependencies.

Group both ends of a range in one action so subscribers never see a range with only one end moved.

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

## How to declare an action {#signatures}

- `action(fn)` keeps the parameters and return type of `fn`. The `action(name, fn)` form accepts a name for MobX compatibility.
- On a class method, use `@action` or `@action(name)`. You can also list `action` in the [annotation map](make-observable.md#annotations).
- Check whether a function is an action with [`isAction(fn)`](is-observable.md#functions).

The wrapper calls `fn` immediately. Reactions wait until the outermost batch ends. If `fn` throws, earlier writes still stand.

The first `await` ends the synchronous part of the call. Group later writes with [`runInAction`](run-in-action.md) or use [`flow`](flow.md) for a series of async steps.

## action.bound

By default, `this` depends on how you call the method. Choose `action.bound` or its named export `actionBound` if you need to pass the method around.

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

With [standard decorators](/stores.md#standard-decorators), put `@actionBound` on the method. To bind all inferred methods at once, pass `autoBind: true` to [`makeAutoObservable`](make-auto-observable.md).
