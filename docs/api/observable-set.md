# observable.set

`observable.set<T>(initial?, options?)` creates an `ObservableSet<T>`. Start with any iterable (`IObservableSetInitialValues<T>`) or leave it empty.

```ts
import { autorun, observable } from '@xmob/core';

const selected = observable.set(['a']);
const stop = autorun(() => console.log([...selected].join(', '))); // a

selected.add('a'); // already present
selected.add('b'); // a, b
selected.replace(['b', 'c']); // b, c
stop();
```

## Which changes trigger an update {#methods-and-tracking}

`ObservableSet` supports standard `Set` methods such as `add`, `delete` and `clear`. Adding `'a'` a second time won’t trigger the reaction.

The `replace(iterable)` method clears the set and adds the new items in one action. It returns the same set. Here `autorun` prints `b, c` once. Calling `selected.replace(['b', 'c'])` again prints `b, c` again, even though the final membership is the same.

`has(value)`, `size` and iteration all track the whole set. A function that checks `selected.has('a')` can run again when you add `'b'`. For a subscription per key, use [`observable.map`](observable-map.md).

## Look up an object by reference {#object-identity}

By default, xmob stores an observable copy of a plain object. Looking up the original reference with `rows.has(row)` returns `false`. Store IDs or pass `{ deep: false }` to preserve the original references.

```ts
import { observable } from '@xmob/core';

const row = { id: 1 };
const rows = observable.set([row], { deep: false });
console.log(rows.has(row)); // true
```
