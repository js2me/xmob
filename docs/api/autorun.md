# autorun

`autorun(view, options?)` runs `view` once and repeats it whenever an observable read during the latest run changes.

```ts
import { autorun, observable } from '@xmob/core';

const user = observable({ name: 'Ada', online: false });
const stop = autorun(() => console.log(user.online ? user.name : 'Offline'));

user.name = 'Lin'; // name was never read
user.online = true; // Lin
user.name = 'Sam'; // Sam
stop();
```

## Callback and return value

`view(context)` tracks synchronous reads, including reads in helper functions. Reads inside an explicit [action](action.md), after an `await` or in a timer do not subscribe the view. The callback's return value is ignored.

The `IReactionContext` passed to the callback exposes two methods.

- `onCleanup(fn)` registers a synchronous cleanup before the next run and on disposal. Cleanups run in reverse order with tracking disabled.
- `dispose()` stops the subscription, even during its first run.

The call returns an `IReactionDisposer`. Call `stop()` or use `using stop = autorun(...)` in a scope that supports `Symbol.dispose`. A subscription created inside an [injector](create-injector.md) normally stops when that injector is destroyed.

## Options

By default, `autorun` runs synchronously at the end of the current batch. In a deferred model it starts on mount. [`reaction`](reaction.md) shares these `IAutorunOptions`.

| Option           | Effect                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------- |
| `name`           | Label the subscription for diagnostics.                                                           |
| `delay`          | Schedule the run after this many milliseconds. Default is `0`.                                    |
| `scheduler(run)` | Decide when to call `run`. Takes precedence over `delay`.                                         |
| `signal`         | Stop on abort. An already aborted signal prevents startup.                                        |
| `onError(error)` | Handle synchronous failures. An unhandled failure stops the subscription and propagates.          |
| `manualCleanup`  | Set to `true` to take over disposal from the injector. Deferred startup and `signal` still apply. |

## Cleanup example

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

To run only when a **selected result** changes, use [`reaction`](reaction.md). To stop at the first match, use [`when`](when.md).
