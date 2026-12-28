# observable.set

`observable.set<T>(initial?, options?)` returns an `ObservableSet<T>`. It accepts any iterable (`IObservableSetInitialValues<T>`) and starts empty by default.

```ts
import { autorun, observable } from '@xmob/core';

const selected = observable.set(['a']);
const stop = autorun(() => console.log([...selected].join(', '))); // a

selected.add('a'); // already present
selected.add('b'); // a, b
selected.replace(['b', 'c']); // b, c
stop();
```

## Methods and tracking

The result extends `Set`. Use `add`, `delete` and `clear` as usual. `replace(iterable)` replaces the contents in one action and returns the same set.

`has(value)`, `size` and iteration share one dependency. Changing another member can rerun a `has` reader. For separate subscriptions per key, use [`observable.map`](observable-map.md).

## Object identity

Deep conversion can replace an inserted plain object with an observable copy. Use IDs for membership, or pass `{ deep: false }` to look up the original reference.

```ts
import { observable } from '@xmob/core';

const row = { id: 1 };
const rows = observable.set([row], { deep: false });
console.log(rows.has(row)); // true
```
