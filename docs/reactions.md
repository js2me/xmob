# Reactions

A reaction runs code when observed data changes. For a value that other code should read, prefer a [computed value](computed.md). For work that must clean up before restarting, use a [scoped effect](signals.md).

## Track synchronous reads with autorun

```ts
import { autorun, observable, untracked } from '@xmob/core';

const review = observable({ compact: true, count: 2, title: 'Files', debug: false });
const stop = autorun(() => {
  const label = review.compact ? review.count : review.title;
  console.log(
    label,
    untracked(() => review.debug),
  );
});

review.title = 'Source'; // no output while compact
review.debug = true; // no subscription
review.compact = false; // Source true
review.count++; // count is no longer read
stop();
```

By default `autorun` runs immediately, then follows the fields read on its latest run. New subscriptions inside a batch wait until the batch ends. Reads after an `await`, in a timer or in an explicit action sit outside the tracked read.

## Watch a selected value with reaction

```ts
import { observable, reaction } from '@xmob/core';

const review = observable({ file: 'index.ts', user: 'Ada' });
const stop = reaction(
  () => review.file,
  (file, previous) => console.log(previous, file, review.user),
  { fireImmediately: true },
);

review.user = 'Lin';
review.file = 'test.ts';
stop();
```

Only the selector tracks reads. The effect runs as an action when the selector result changes. With `fireImmediately: true` the first effect receives `undefined` as its previous value. The default is to wait for the first change.

Returning a mutable object by itself tracks its identity. Select the specific fields you care about. For a newly allocated array of values, pass `{ equals: comparer.shallow }`.

## Wait once with when

```ts
import { observable, when } from '@xmob/core';

const connected = observable.box(false);
const ready = when(() => connected.get(), { timeout: 1000 });
connected.set(true);
await ready;
```

`when(predicate, effect)` runs the effect once and returns a disposer. Without an effect, `when` returns a promise. Calling `ready.cancel()`, aborting a supplied signal or reaching the timeout rejects the promise with `WHEN_CANCELLED`, `WHEN_ABORTED` or `WHEN_TIMEOUT` respectively. Handle these outcomes when work can be interrupted.

## Scheduling and disposal

| Option      | Behavior                                                                                                |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| `signal`    | Aborting stops the subscription                                                                         |
| `delay`     | Schedule a run after the given number of milliseconds                                                   |
| `scheduler` | Receive the function to run, for example `(run) => queueMicrotask(run)`. Takes precedence over `delay`. |
| `onError`   | Handle a synchronous error from the tracked code                                                        |

`autorun` and `reaction` support these options. A reaction reads its first selector value synchronously once the surrounding batch ends, even with a scheduler. `when` has its own `timeout`, `signal` and `onError` options.

Call the returned disposer when the owner closes. Inside a component model constructor, the adapters defer subscriptions until mount and dispose them with the model. A standalone subscription, including one created later in an event handler, needs its own owner.

An unhandled error stops the failing subscription. Other queued reactions still get a chance to run. A loop of reactions that continuously write their own inputs can raise `Reaction cycle`. Prefer a getter for derived data.
