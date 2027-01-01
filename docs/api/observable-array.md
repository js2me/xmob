# observable.array

`observable.array<T>(initial?, options?)` creates an observable array of type `IObservableArray<T>`. Pass an array, including a `readonly` array, or start empty. Use standard array methods, indexing and iteration.

```ts
import { observable } from '@xmob/core';

const queue = observable.array(['a', 'b', 'a']);
console.log(queue.remove('a')); // true
console.log(queue.replace(['c'])); // ['b', 'a']
console.log(queue.clear()); // ['c']
```

## Remove one item or replace the list {#additional-methods}

| Method                   | Result                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------- |
| `remove(value): boolean` | Finds the first match with `indexOf`. Returns `true` if it removed an item and `false` otherwise. |
| `replace(values): T[]`   | Keeps the array, swaps in the new items and returns the old ones.                                 |
| `clear(): T[]`           | Removes and returns every item.                                                                   |

## Which changes trigger a reader {#tracking}

xmob tracks the array as a whole. A function that reads `queue[0]` or `queue.length` can run again when you change `queue[1]`. Methods such as `push` and `splice` group their writes. For a separate subscription per key, use [`observable.map`](observable-map.md).

By default, xmob makes plain objects and collections observable as they enter the array. If the stored object differs from the one you passed in, call `remove` with the stored reference. To keep original references, set `{ deep: false }`.

[`observable(array)`](observable.md) creates the same kind of array. To remove by position, call [`remove(array, index)`](collection-helpers.md#remove).
