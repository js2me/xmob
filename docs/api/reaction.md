# reaction

`reaction(expression, effect, options?)` watches the result of `expression`. When it changes, xmob runs `effect` inside an action.

Here only `doc.id` decides when to print. Editing the title alone produces no output. Switching to document `2` prints both IDs and the latest title.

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

## What to read and where to run the effect {#parameters-and-return-value}

- `expression(reader): T` reads dependencies synchronously and returns the value to compare. Call `reader.dispose()` on the `IReactionPublic` argument to stop tracking.
- `effect(next, previous, context)` receives the new and previous values. Its own reads don’t create subscriptions. The `IReactionContext` argument gives you `dispose()` and [`onCleanup(fn)`](autorun.md#cleanup-example). Cleanup runs before the next effect and on disposal. If the values compare equal, the current effect stays active.
- Call the returned `IReactionDisposer` to stop. By default, destroying the [injector](create-injector.md) that created the reaction also stops it.

## Options

`IReactionOptions<T, Immediate>` includes [the options for `autorun`](autorun.md#options) (`name`, `signal`, `delay`, `scheduler`, `onError` and `manualCleanup`) plus two settings that control when the effect runs.

- `fireImmediately` defaults to `false`. Set it to `true` to run the effect on the first read. On that call `previous` is `undefined`. Later calls receive the previous result.
- `equals(previous, next)` uses `Object.is` by default. Return `true` to skip the effect. See [`comparer`](comparer.md) for built-in alternatives.

Once the owner is active, the first read runs at the end of the current batch. `delay` and `scheduler` affect only later reads.

## Watch the name even if the user object changes {#select-individual-fields}

`() => state.user` tracks replacement of the user object. To react to name edits, read `first` and `last` instead. The example builds a new array on every read, so `comparer.shallow` compares the two names. Replacing the user with another Ada Lovelace produces no output.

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
