# Working with collections {#collection-helpers}

Use the same functions from `@xmob/core` to read and update objects, arrays, maps and sets. When the collection is observable, xmob [tracks the reads](/collections.md). Here a single call to `set` adds two scores, then another updates Ada’s score.

```ts
import { entries, get, has, keys, observable, remove, set, values } from '@xmob/core';

const scores = observable.map<string, number>();
set(scores, { ada: 4, lin: 2 });
set(scores, 'ada', 5);
console.log(get(scores, 'ada'), has(scores, 'lin')); // 5 true

remove(scores, 'lin');
console.log(keys(scores), values(scores), entries(scores)); // ['ada'] [5] [['ada', 5]]
```

## keys, values and entries

`keys(target)`, `values(target)` and `entries(target)` each return a new array. Objects in it still refer to the originals. Use [`toJS`](to-js.md) for a recursive snapshot of observable data.

The pairs returned by `entries` depend on the collection.

| Target | Entries                                                            |
| ------ | ------------------------------------------------------------------ |
| Object | `[key, value]` for each of the object’s own enumerable string keys |
| Array  | `[index, value]` with a numeric index                              |
| Map    | `[key, value]` with the original key                               |
| Set    | `[value, value]`                                                   |

## get and has

- `get(target, key)` reads an object field, an array element or a map entry. For a missing map key it returns `undefined`.
- `has(target, key)` tells you whether the key exists, even when its value is `undefined`. It uses `in` on objects and arrays and `.has(key)` on maps and sets.

## set

- `set(target, key, value)` writes one field, array element or map entry.
- `set(target, record)` copies the record’s enumerable string entries in one [action](action.md).
- `set(setObject, value)` adds `value` to a set.

Each form returns `void`. To add an observable field to a class instance, use [`extendObservable`](extend-observable.md).

## remove

`remove(target, key)` deletes a property, map entry or set member and returns `void`. For an array, the second argument is an index. The call removes one item with `splice(index, 1)`. To remove the first matching value, use [`array.remove(value)`](observable-array.md#additional-methods).
