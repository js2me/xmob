# reaction

`reaction(expression, effect, options?)` tracks the result of `expression`. It runs `effect` as an action when that result changes.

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

## Parameters and return value

- `expression(reader): T` reads the dependencies synchronously and returns the value to compare. The `IReactionPublic` reader exposes `dispose()`.
- `effect(next, previous, context)` runs without tracking its own reads. Its `IReactionContext` supports `dispose()` and [`onCleanup(fn)`](autorun.md#cleanup-example). Cleanup runs before the next **effect** and on disposal. An equal result keeps the current effect active.
- The returned `IReactionDisposer` stops tracking when you call it. An owning [injector](create-injector.md) also disposes the reaction by default.

## Options

`IReactionOptions<T, Immediate>` accepts [the autorun options](autorun.md#options) (`name`, `signal`, `delay`, `scheduler`, `onError`, `manualCleanup`) and two additional options.

- `fireImmediately` defaults to `false`. Set it to `true` to run the effect on the first evaluation with `previous` set to `undefined`. Later calls receive the previous selection.
- `equals(previous, next)` defaults to `Object.is`. Return `true` to skip the effect. See [`comparer`](comparer.md).

The initial selection runs when the surrounding batch ends, once the owner is active. `delay` and `scheduler` apply to subsequent evaluations.

## Select individual fields

Returning `() => state.user` only follows replacement of the user. To track changes inside it, select the fields. For a fresh array, compare its entries.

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

Use [`computed`](computed.md) for a result other code can read. An effect that keeps writing its own input can cause [xmob 2](/errors/2.md). For manual dependency tracking in a renderer, see [`Reaction`](reaction-class.md).
