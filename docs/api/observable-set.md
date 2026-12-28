# observable.set

`observable.set<T>(initial?, options?)` creates an `ObservableSet<T>`. Start with any iterable (`IObservableSetInitialValues<T>`) or leave it empty. An item can appear only once. Adding `'a'` a second time leaves the selection unchanged.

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

`ObservableSet` extends `Set`, so `add`, `delete` and `clear` work as usual. To change the whole selection in one action, call `replace(iterable)`. It returns the same set.

`has(value)`, `size` and iteration all track the whole set. A function that checks `selected.has('a')` can run again when you add `'b'`. For a subscription per key, use [`observable.map`](observable-map.md).

## Look up an object by reference {#object-identity}

By default, xmob may store an observable copy of a plain object. In that case `rows.has(row)` won’t find the original. Store IDs instead, or pass `{ deep: false }` to keep the original objects.

```ts
import { observable } from '@xmob/core';

const row = { id: 1 };
const rows = observable.set([row], { deep: false });
console.log(rows.has(row)); // true
```
