# when

Watch a synchronous predicate until it first returns `true`. The subscription stops before the effect runs or the promise resolves.

```ts
import { observable, when } from '@xmob/core';

const connected = observable.box(false);
const ready = when(() => connected.get(), { timeout: 1000 });

connected.set(true);
await ready;
console.log('Connected');
```

## Signatures and return values

- `when(predicate, options?)` returns a `CancellablePromise<void>`. Await it or call `cancel()` to reject it.
- `when(predicate, effect, options?)` returns an `IReactionDisposer`. Call it to stop waiting without running the effect.

`predicate: () => boolean` runs at startup and tracks the observables it reads. An initially true predicate succeeds on the first evaluation. `effect: () => void` runs once inside an [action](action.md).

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

`IWhenOptions` accepts `name`, `timeout` in milliseconds (no limit by default), `signal`, `manualCleanup` and `onError`. In an [injection context](inject.md), the owner stops the subscription on destruction unless `manualCleanup: true` is set.

Handle promise rejections with `try/catch`. You can distinguish interruptions by the error message.

- `WHEN_CANCELLED` follows a call to `promise.cancel()`.
- `WHEN_ABORTED` means the supplied signal aborted or the owning scope closed.
- `WHEN_TIMEOUT` means the predicate did not match before the timeout.

In the effect form, calling the disposer or aborting stops the subscription silently. A timeout or synchronous callback error goes to `onError(error)` and otherwise propagates.
