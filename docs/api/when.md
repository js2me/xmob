# when

`when` waits for a synchronous condition to return `true`. It stops watching before it runs your callback or resolves the promise. Here the connection has one second to open.

```ts
import { observable, when } from '@xmob/core';

const connected = observable.box(false);
const ready = when(() => connected.get(), { timeout: 1000 });

connected.set(true);
await ready;
console.log('Connected');
```

## Wait with a promise or a callback {#signatures-and-return-values}

- `when(predicate, options?)` returns a `CancellablePromise<void>`. Use `await` to wait for the match. Calling `cancel()` rejects the promise.
- `when(predicate, effect, options?)` returns an `IReactionDisposer`. Call it to stop waiting and skip the effect.

`predicate: () => boolean` runs at startup and subscribes to the fields it reads. If the first check passes, the wait is already over. The callback `effect: () => void` runs once inside an [action](action.md).

```ts
import { observable, when } from '@xmob/core';

const count = observable.box(2);
const stop = when(
  () => count.get() === 0,
  () => console.log('All done'),
);

count.set(0); // All done
count.set(1);
count.set(0); // no output
stop(); // safe after a match
```

## Options and cancellation

In `IWhenOptions`, set `timeout` in milliseconds to limit the wait. By default there’s no deadline. You can also pass `name`, `signal`, `onError` and `manualCleanup`. In an [injection context](inject.md), destroying the injector ends the wait unless you set `manualCleanup: true`.

For the promise form, wrap `await` in `try/catch`. Errors from `predicate` and timeouts reach `catch` even when you supply `onError`. Check the error message to find out why the wait ended.

- `WHEN_CANCELLED` means your code called `promise.cancel()`.
- `WHEN_ABORTED` means the signal fired or the owning injector was destroyed.
- `WHEN_TIMEOUT` means the deadline passed before the condition became true.

With a callback, disposal and abort both stop the wait silently. A timeout or a synchronous exception goes to `onError(error)`. Without that handler, xmob throws the error.
