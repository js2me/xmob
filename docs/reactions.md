# Reactions

When the user selects a file, a reaction can load its preview. If they switch files before the request finishes, [`onCleanup`](#restart-work-when-inputs-change) can cancel it. For a value like the number of selected files, use [`computed`](computed.md).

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

[`autorun`](api/autorun.md) runs immediately by default. While `compact` is true, it reads `count` and skips `title`. Once `compact` flips to false it reads `title` instead, so incrementing `count` no longer produces output. `untracked` lets us print `debug` without subscribing to it.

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

Here [`reaction`](api/reaction.md) watches `review.file`. Changing `user` alone prints nothing. When `file` changes, the effect prints the previous file, the new file and the current user, `Lin`.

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

Here `ready` resolves as soon as `connected` becomes true. A pending promise rejects with `WHEN_CANCELLED` if you call `ready.cancel()`, `WHEN_ABORTED` if its signal fires, or `WHEN_TIMEOUT` if the time runs out.

If you prefer a callback, [`when(predicate, effect)`](api/when.md) runs the effect once and returns a function that lets you stop waiting.

## Cancel a request when the file changes {#restart-work-when-inputs-change}

Read `props.id` before starting the request so `autorun` can track it. Each run gets its own `AbortController`. When the user picks another file, `onCleanup` aborts the old request. Closing the preview aborts the last one.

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

You can register several cleanup functions per run. xmob calls them in reverse order and ignores any fields they read. A `reaction` effect receives `onCleanup` in its third argument. Here the socket stays open as long as the selected URL stays the same.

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

Even with a scheduler, `reaction` reads its initial value synchronously as soon as the surrounding batch ends. `when` accepts `timeout`, `signal` and `onError` separately.

Inside an [injection context](di.md), the current injector stops all three kinds of subscriptions when it’s destroyed. A pending `when` promise rejects with `WHEN_ABORTED`. To pick the injector yourself, use `injector.run(() => autorun(...))`.

Subscriptions created in a component model or one of its services wait until mount. They never start on the server or if the framework discards the render.

With no injector, call the returned stop function or pass an `AbortSignal`. You can take over cleanup inside an injector with `manualCleanup: true`. The signal and the wait for mount still apply.

An unhandled error stops that subscription. Other reactions in the queue still run. If a reaction keeps changing a field it reads, you can hit [xmob 2](errors/2.md). Check whether a getter could calculate the value directly.
