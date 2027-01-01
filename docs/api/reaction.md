# reaction

`reaction(expression, effect, options?)` watches the result of `expression`. When it changes, xmob runs `effect` inside an action.

```ts
import { observable, reaction } from '@xmob/core';

const doc = observable({ id: 1, title: 'Draft' });
const stop = reaction(
  () => doc.id,
  (id, previous) => console.log(previous, id, doc.title),
);

doc.title = 'Published'; // only the effect reads the title
doc.id = 2; // 1 2 Published
stop();
```

The reaction tracks `doc.id`. Only the effect reads `doc.title`, so renaming the document doesn’t trigger it. When `doc.id` changes, the effect prints both IDs and the current title.

## What to read and where to run the effect {#parameters-and-return-value}

- `expression(reader): T` reads dependencies synchronously and returns the value to compare. Call `reader.dispose()` on the `IReactionPublic` argument to stop tracking.
- `effect(next, previous, context)` receives the new and previous values. Its own reads don’t create subscriptions. The `context` argument of type `IReactionContext` gives you `dispose()` and [`onCleanup(fn)`](autorun.md#cleanup-example). Cleanup runs before the next effect and on disposal. If the values compare equal, the current effect stays active.
- Call the returned `IReactionDisposer` (`stop()` in the example) to unsubscribe. By default the [injector](create-injector.md) stops the reaction when it closes.

## Options

`IReactionOptions<T, Immediate>` includes [the options for `autorun`](autorun.md#options) (`name`, `signal`, `delay`, `scheduler`, `onError` and `manualCleanup`) plus two settings that control when the effect runs.

- `fireImmediately` defaults to `false`. Use `fireImmediately: true` to run the effect on the first read. On that call `previous` is `undefined`. Later calls receive the previous result.
- `equals(previous, next)` uses `Object.is` by default. Return `true` to skip the effect. See [`comparer`](comparer.md) for built-in alternatives.

By default, the initial read runs immediately once the owner is active. If a `runInAction` call starts a `transaction` that creates a reaction, the first read waits for the outer `runInAction` to finish. Only later reads use `delay` and `scheduler`.

Without `onError`, a synchronous exception in `expression` or `effect` stops this `reaction` and propagates to the caller.

## Track individual fields {#select-individual-fields}

`() => state.user` tracks replacement of the object. To track changes to its fields, read them in the expression. When returning an array of fields, use `comparer.shallow` to compare its elements.

```ts
import { comparer, observable, reaction } from '@xmob/core';

const state = observable({ user: { first: 'Ada', last: 'Lovelace' } });
const stop = reaction(
  () => [state.user.first, state.user.last],
  (names) => console.log(names.join(' ')),
  { equals: comparer.shallow, fireImmediately: true },
); // Ada Lovelace

state.user = { first: 'Ada', last: 'Lovelace' }; // no output
state.user.last = 'Byron'; // Ada Byron
stop();
```

If other code needs to read the result, use [`computed`](computed.md). If the effect keeps changing its own input, see [xmob 2](/errors/2.md). For a renderer that schedules its own updates, use the [`Reaction` class](reaction-class.md).
