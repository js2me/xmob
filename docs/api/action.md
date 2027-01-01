# action

`action(fn)` returns a function that groups the changes made by `fn`. Reactions run once the action finishes.

To move a range without changing its length, update both ends in the same action.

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

`move(2)` returns `7`. The console goes straight from `0 5` to `2 7`. If you moved each end separately, `autorun` would also print `2 5` between those lines.

## How to declare an action {#signatures}

- `action(fn)` keeps the parameters and return type of `fn`. The `action(name, fn)` form accepts a name for MobX compatibility.
- On a class method, use `@action` or `@action(name)`. You can also list `action` in the [annotation map](make-observable.md#annotations).
- Check whether a function is an action with [`isAction(fn)`](is-observable.md#functions).

When one action calls another, reactions wait for the outermost action to finish. If the action throws, changes already made still stand.

A reaction that calls an action doesn’t subscribe to fields that the action reads.

The first `await` ends the synchronous part of the call. Group later writes with [`runInAction`](run-in-action.md) or use [`flow`](flow.md) for a series of async steps.

## action.bound

Passing a method as an event handler can change its `this` value. Use `action.bound` to bind it to the instance. Now calling `increment()` on its own still updates `counter`.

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
