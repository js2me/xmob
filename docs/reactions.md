# Reactions

A reaction runs code when observed data changes. For a value that other code should read, prefer a [computed value](computed.md). Use [`onCleanup`](#restart-work-when-inputs-change) for resources that need to be released before restarting.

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

By default [`autorun`](api/autorun.md) runs immediately, then follows the fields read on its latest run. New subscriptions inside a batch wait until the batch ends. Reads after an `await`, in a timer or in an explicit action sit outside the tracked read.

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

In [`reaction`](api/reaction.md), only the selector tracks reads. The effect runs as an action when the selector result changes. With `fireImmediately: true` the first effect receives `undefined` as its previous value. The default is to wait for the first change.

Returning a mutable object by itself tracks its identity. Select the specific fields you care about. For a newly allocated array of values, pass `{ equals: comparer.shallow }`.

## Wait once with when

```ts
import { observable, when } from '@xmob/core';

const connected = observable.box(false);
const ready = when(() => connected.get(), { timeout: 1000 });
connected.set(true);
await ready;
```

[`when(predicate, effect)`](api/when.md) runs the effect once and returns a disposer. Without an effect, `when` returns a promise. Calling `ready.cancel()`, aborting a supplied signal or reaching the timeout rejects the promise with `WHEN_CANCELLED`, `WHEN_ABORTED` or `WHEN_TIMEOUT` respectively. Handle these outcomes when work can be interrupted.

## Restart work when inputs change

`autorun` tracks synchronous reads. Read the prop before the first asynchronous step, then attach a cleanup to the current run. Here a new file ID aborts the old request. Closing the model aborts the last request too.

```tsx
import { autorun, component, makeAutoObservable } from '@xmob/core';

class Preview {
  text = 'Loading…';

  constructor(readonly props: { id: string }) {
    makeAutoObservable(this, { props: false });
    autorun(({ onCleanup }) => {
      const id = props.id;
      const controller = new AbortController();
      const { signal } = controller;
      onCleanup(() => controller.abort());
      this.text = 'Loading…';

      fetch('/files/' + encodeURIComponent(id), { signal })
        .then((response) => {
          if (!response.ok) throw new Error('File unavailable');
          return response.text();
        })
        .then((text) => {
          if (!signal.aborted) this.text = text;
        })
        .catch(() => {
          if (!signal.aborted) this.text = 'Unable to load this file';
        });
    });
  }
}

export const FilePreview = component(Preview, (model) => <pre>{model.text}</pre>);
```

Each run can register several cleanups. They run in reverse order without tracking reads. The third argument of a `reaction` effect also exposes `onCleanup`. When the selector returns an equal value, the existing effect stays active.

```ts
import { observable, reaction } from '@xmob/core';

const url = observable.box('wss://example.com/events');
const stop = reaction(
  url.get,
  (next, previous, { onCleanup }) => {
    const socket = new WebSocket(next);
    onCleanup(() => socket.close());
  },
  { fireImmediately: true },
);
stop();
```

## Scheduling and disposal

| Option      | Behavior                                                                                                |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| `signal`    | Aborting stops the subscription                                                                         |
| `delay`     | Schedule a run after the given number of milliseconds                                                   |
| `scheduler` | Receive the function to run, for example `(run) => queueMicrotask(run)`. Takes precedence over `delay`. |
| `onError`   | Handle a synchronous error from the tracked code                                                        |

`autorun` and `reaction` support these options. A reaction reads its first selector value synchronously once the surrounding batch ends, even with a scheduler. `when` has its own `timeout`, `signal` and `onError` options.

Inside an [injection context](di.md), all three subscriptions stop with the current injector. A component model and its providers defer startup until mount, so server rendering and discarded renders never start them. Use `injector.run(() => autorun(...))` to choose an owner explicitly. Destroying the owner rejects a pending `when` promise with `WHEN_ABORTED`.

Outside a scope, call the returned disposer yourself or supply an `AbortSignal`. The `manualCleanup: true` option lets you control disposal inside a scope too. It still respects deferred startup and abort signals.

An unhandled error stops the failing subscription. Other queued reactions still get a chance to run. A loop of reactions that continuously write their own inputs can raise [`Circular reaction` (xmob 2)](errors/2.md). Prefer a getter for derived data.
