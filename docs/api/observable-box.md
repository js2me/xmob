# observable.box

`observable.box` holds one observable value. Read it with `get()` and replace it with `set(value)`.

```ts
import { autorun, observable } from '@xmob/core';

const selection = observable.box<number>();
const stop = autorun(() => console.log(selection.get())); // undefined
selection.set(42); // 42
selection.set(42); // no output
stop();
```

## With or without an initial value {#signatures}

- `observable.box<T>(value, options?)` starts with `value` and returns `IObservableValue<T>`.
- `observable.box<T>()` returns `IObservableValue<T | undefined>`. Until the first write, `get()` returns `undefined`.

Calling `get()` in a reaction subscribes it to the box. The first `selection.set(42)` triggers the reaction. Setting the same value again skips it. The `set(next)` method returns `void`.

## Options

By default, xmob converts plain objects and nested collections when creating a box or accepting a new value. To keep the original reference, pass `deep: false`.

On `set(next)`, `equals(previous, next)` receives the stored value and the original input. The default comparison is `Object.is`. If the comparison returns `true`, xmob skips conversion of the new value and its children. MobX converts the new value before comparing it.

```ts
import { comparer, observable } from '@xmob/core';

const original = { name: 'Ada' };
const profile = observable.box(original, { deep: false, equals: comparer.shallow });
profile.set({ name: 'Ada' });
console.log(profile.get() === original); // true
```

Both objects have the name `'Ada'`. Since `comparer.shallow` considers them equal, `profile.get()` returns the original object.

[`observable(0)`](observable.md) also gives you a box. With `observable({ name: 'Ada' })` you can assign `name` directly. Use [`isBoxedObservable`](is-observable.md#containers) to check which form you have.
