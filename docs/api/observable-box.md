# observable.box

Store a single replaceable value. A box is useful for a primitive or when the entire object may change.

```ts
import { autorun, observable } from '@xmob/core';

const selection = observable.box<number>();
const stop = autorun(() => console.log(selection.get())); // undefined
selection.set(42); // 42
selection.set(42); // no output
stop();
```

## Signatures

- `observable.box<T>(value, options?)` returns `IObservableValue<T>`.
- `observable.box<T>()` starts with `undefined` and returns `IObservableValue<T | undefined>`.

`get()` reads the current value and subscribes the active reader. `set(next)` returns `void`. If the values compare equal, the box retains the old value.

## Options

By default, the box converts nested plain objects and collections on creation and assignment. Set `deep: false` to keep the supplied reference. `equals(previous, next)` defaults to `Object.is` and runs before conversion.

```ts
import { comparer, observable } from '@xmob/core';

const original = { name: 'Ada' };
const profile = observable.box(original, { deep: false, equals: comparer.shallow });
profile.set({ name: 'Ada' });
console.log(profile.get() === original); // true
```

[`observable(0)`](observable.md) also returns a box. `observable({ name: 'Ada' })` returns an object with a directly assignable `name` field. Use [`isBoxedObservable`](is-observable.md#containers) to distinguish them.
