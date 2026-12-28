# observable.array

`observable.array<T>(initial?, options?)` returns a new `IObservableArray<T>`. It accepts a readonly array and defaults to an empty list. The result supports normal array indexing, iteration and mutation.

```ts
import { observable } from '@xmob/core';

const queue = observable.array(['a', 'b', 'a']);
console.log(queue.remove('a')); // true
console.log(queue.replace(['c'])); // ['b', 'a']
console.log(queue.clear()); // ['c']
```

## Additional methods

| Method                   | Result                                                                             |
| ------------------------ | ---------------------------------------------------------------------------------- |
| `remove(value): boolean` | Remove the first matching value using `indexOf` and report whether it was present. |
| `replace(values): T[]`   | Replace all elements in place and return the removed elements.                     |
| `clear(): T[]`           | Empty the array and return its previous elements.                                  |

## Tracking

Array reads share a dependency. Changing an element can also rerun a reader of another index or `length`. Mutators such as `push` and `splice` batch their writes. For per-key subscriptions, use [`observable.map`](observable-map.md).

By default, initial and inserted plain objects and collections become observable. Pass `{ deep: false }` to preserve item identity. With deep conversion, pass the stored element to `remove` if it differs from the original object.

[`observable(array)`](observable.md) infers this container for an ordinary array. [`remove(array, index)`](collection-helpers.md#remove) removes by index.
