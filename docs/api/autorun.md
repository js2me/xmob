# autorun

`autorun(view, options?)` runs `view` and subscribes to the observable values it reads. When any of them change, xmob runs `view` again. Call the returned function to stop the reaction.

While `user.online` is `false`, the reaction prints `Offline` and ignores changes to `user.name`. When the user comes online, it prints `Lin` and starts tracking the name.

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

`view(context)` tracks synchronous reads, including reads in functions it calls. Reads inside an explicit [`action`](action.md), after `await` or in a timer don’t create subscriptions. xmob ignores the return value of `view`.

When [`makeAutoObservable`](make-auto-observable.md#inference) infers a method, xmob tracks its reads if `autorun` calls it. For example, if `readCount()` returns `this.count`, then `autorun(() => store.readCount())` runs again when `store.count` changes.

The `context` argument implements `IReactionContext` and provides two methods.

- `onCleanup(fn)` runs `fn` before the next call to `view` and when you stop the subscription. If you register several callbacks, xmob runs them synchronously in reverse order without tracking their reads.
- `dispose()` lets `view` stop itself, even on the first run.

In this example, `stop` is the returned `IReactionDisposer`. With `Symbol.dispose` support, write `using stop = autorun(...)` to stop the reaction when you leave the block. By default, an [injector](create-injector.md) stops its subscriptions when it closes.

## Options

By default, `autorun` calls `view` immediately. Inside an action or transaction, the first run waits for the outermost action or transaction to finish. In a component model it waits for mount. The same `IAutorunOptions` also work with [`reaction`](reaction.md).

| Option           | Effect                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `name`           | Identifies this subscription in diagnostics.                                                                              |
| `delay`          | Wait this many milliseconds before each run, including the first. Defaults to `0`.                                        |
| `scheduler(run)` | Call `run` when you’re ready. A custom `scheduler` overrides `delay`.                                                     |
| `signal`         | An abort stops the subscription. An already aborted signal prevents the first run.                                        |
| `onError(error)` | Handles synchronous errors in `view` in place of the default log.                                                         |
| `manualCleanup`  | Set to `true` to stop the subscription yourself when the injector goes away. Deferred activation and `signal` still work. |

Without `onError`, xmob [logs a synchronous error in `view`](/errors/12.md) and keeps watching the values read before the exception. When one changes, `view` runs again, even if the first run failed. In production the log contains only the link to the error guide.

## Cleanup between runs {#cleanup-example}

To leave the previous room when you switch rooms, save the name in a local variable.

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

By the time cleanup runs, `room.get()` returns `'Docs'`, but `name` from the previous run still holds `'Lobby'`. The console prints `Leave Lobby` before `Join Docs`.

Use [`reaction`](reaction.md) when you want to compare a selected value before running an effect. Use [`when`](when.md) to stop after the first match.

## Subscribe to one box or computed value {#subscribe}

Use `subscribe(source, listener)` when the source is fixed. It calls the listener immediately with the current value, even inside a transaction. Writes before delivery are combined into one update at the end of the transaction. If a listener writes again, another update can run before `runInAction` returns. The example logs `false` and then `true`. Setting the count to 2 leaves the computed value unchanged.

```ts
import { computed, observable, runInAction } from '@xmob/core';
import { subscribe } from '@xmob/core/subscribe';

const count = observable.box(0);
const odd = computed(() => count.get() % 2 === 1);
const stop = subscribe(odd, (value) => console.log(value)); // false
count.set(2);
runInAction(() => {
  count.set(4);
  count.set(5);
}); // true
stop();
```

All listeners share one read per update. Reading other observables inside the listener creates no extra dependencies. Use `autorun` for dynamic tracking.

Call `stop()` or use `Symbol.dispose` to unsubscribe. The injector does not manage this subscription. An exception on the first call cancels registration. On later updates, the other listeners still run and the first error propagates to the caller.
