# autorun

`autorun(view, options?)` runs `view` once, then watches what it read. Each run replaces the previous set of dependencies.

An inactive branch creates no subscriptions. A name change matters only while the user is online.

```ts
import { autorun, observable } from '@xmob/core';

const user = observable({ name: 'Ada', online: false });
const stop = autorun(() => console.log(user.online ? user.name : 'Offline'));

user.name = 'Lin'; // name was never read
user.online = true; // Lin
user.name = 'Sam'; // Sam
stop();
```

## What the callback reads and how to stop it {#callback-and-return-value}

`view(context)` tracks synchronous reads, even in functions it calls. Reads inside an explicit [action](action.md), after `await` or in a timer don’t count. xmob ignores the return value of `view`.

The callback receives an `IReactionContext` with two methods.

- `onCleanup(fn)` runs `fn` before the next call to `view` and when you stop the subscription. If you register several callbacks, xmob runs them synchronously in reverse order without tracking their reads.
- `dispose()` lets `view` stop itself, even on the first run.

The returned `IReactionDisposer` lets you stop early. With `Symbol.dispose` support you can write `using stop = autorun(...)`. An [injector](create-injector.md) automatically stops its subscriptions when destroyed.

## Options

By default, `autorun` runs synchronously at the end of the current batch. In a model with deferred activation the first run waits for mount. [`reaction`](reaction.md) accepts the same `IAutorunOptions`.

| Option           | Effect                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `name`           | Identifies this subscription in diagnostics.                                                                              |
| `delay`          | Wait this many milliseconds before running. Defaults to `0`.                                                              |
| `scheduler(run)` | Call `run` when you’re ready. If set, xmob ignores `delay`.                                                               |
| `signal`         | An abort stops the subscription. An already aborted signal prevents the first run.                                        |
| `onError(error)` | Handles synchronous errors. Without a handler, xmob stops the subscription and rethrows the error.                        |
| `manualCleanup`  | Set to `true` to stop the subscription yourself when the injector goes away. Deferred activation and `signal` still work. |

## Leave the old room before joining the next {#cleanup-example}

```ts
import { autorun, observable } from '@xmob/core';

const room = observable.box('Lobby');
const stop = autorun(({ onCleanup }) => {
  const name = room.get();
  console.log('Join', name);
  onCleanup(() => console.log('Leave', name));
});

room.set('Docs'); // Leave Lobby, Join Docs
stop(); // Leave Docs
```

Capture the room name when you join. Reading `room.get()` inside cleanup could disconnect you from the room you just selected.

Use [`reaction`](reaction.md) when you want to compare a selected value before running an effect. Use [`when`](when.md) to stop after the first match.
