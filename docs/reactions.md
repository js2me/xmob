# Reactions

Use reactions for side effects and [`computed`](computed.md) for derived values. Register [`onCleanup`](#restart-work-when-inputs-change) to cancel pending work before the next run or when the subscription stops.

## What autorun tracks on each run {#track-synchronous-reads-with-autorun}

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

Initially, [`autorun`](api/autorun.md) prints `2 false`. In compact mode it reads `review.count`, so changing `review.title` has no effect. When `review.compact` becomes `false`, it switches from `review.count` to `review.title`.

xmob collects dependencies afresh on each run. Reading `review.debug` inside `untracked` lets you see its latest value on the next run without subscribing to it.

Only synchronous reads count. Reads after `await`, inside a timer or inside an explicit action won’t add dependencies. A subscription created in a batch starts when the batch ends.

## reaction watches the value you pick {#watch-a-selected-value-with-reaction}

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

The first run prints `undefined index.ts Ada` because there’s no `previous` value yet. Only the effect reads `review.user`, so switching users doesn’t trigger [`reaction`](api/reaction.md). Changing the file prints `index.ts test.ts Lin`.

Only the first function collects dependencies. The second runs as an action. By default it waits for a change. With `fireImmediately: true` it also runs at startup with `undefined` for the previous value.

Returning `review` alone would track the object reference. Read the fields you want to watch. If you return a fresh array of fields, `{ equals: comparer.shallow }` compares its items.

## Wait for a condition with when {#wait-once-with-when}

```ts
import { observable, when } from '@xmob/core';

const connected = observable.box(false);
const ready = when(() => connected.get(), { timeout: 1000 });
connected.set(true);
await ready;
```

After `connected.set(true)`, the condition holds and xmob stops watching. A pending promise rejects with `WHEN_CANCELLED` if you call `ready.cancel()`, `WHEN_ABORTED` if its signal fires, or `WHEN_TIMEOUT` if the time runs out.

With a callback, [`when(predicate, effect)`](api/when.md) returns a function that lets you stop waiting. Once the condition holds, xmob runs `effect` once.

## Cancelling a request when inputs change {#restart-work-when-inputs-change}

To load a new file when `id` changes, read `props.id` synchronously inside `autorun`. Calling `onCleanup(() => controller.abort())` cancels the last request when the file changes or the component unmounts.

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

A response can arrive before cancellation. Check `signal.aborted` so an old response or error can’t overwrite `this.text`.

You can register several cleanup functions per run. xmob calls them in reverse order and ignores any fields they read. A `reaction` effect receives `onCleanup` in its third argument. When `url` changes, close the old connection before opening the next one. Calling `stop()` closes the last connection.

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

## When reactions run and stop {#scheduling-and-disposal}

| Option for `autorun` and `reaction` | What it does                                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------------- |
| `signal`                            | Stop the subscription when the signal aborts.                                             |
| `delay`                             | Wait this many milliseconds before running.                                               |
| `scheduler`                         | Choose when to call `run`, for example `(run) => queueMicrotask(run)`. Overrides `delay`. |
| `onError`                           | Catch synchronous errors in the tracked code.                                             |

Even with a scheduler, `reaction` reads its initial value synchronously as soon as the surrounding batch ends. `when` accepts `timeout`, `signal` and `onError` separately. For `when`, see the [timeout and cancellation options](api/when.md#options-and-cancellation).

Inside an [injection context](di.md), the current injector stops all three kinds of subscriptions when it’s destroyed. A pending `when` promise rejects with `WHEN_ABORTED`. To pick the injector yourself, use `injector.run(() => autorun(...))`.

Subscriptions created in a component model or one of its services wait until mount. They never start on the server or if the framework discards the render.

With no injector, call the returned stop function or pass an `AbortSignal`. You can take over cleanup inside an injector with `manualCleanup: true`. The signal and the wait for mount still apply.

Without `onError`, [`autorun` logs a synchronous exception in its callback](errors/12.md) and keeps watching the values read before it failed. An unhandled exception in `reaction` stops that subscription and propagates to the caller. Other reactions in the queue still run.

If a reaction keeps changing a field it reads, you can hit [xmob 2](errors/2.md). Check whether a getter could calculate the value directly.
