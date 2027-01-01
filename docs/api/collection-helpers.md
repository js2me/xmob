# Working with collections {#collection-helpers}

Use the same functions from `@xmob/core` to read and update objects, arrays, maps and sets. When the collection is observable, xmob [tracks the reads](/collections.md).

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

`keys(target)` returns an array of keys, `values(target)` an array of values and `entries(target)` an array of pairs. All three retain references to nested objects. Use [`toJS`](to-js.md) to copy nested observable data.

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
- `set(target, record)` copies the own enumerable string properties of `record` into `target` in one [action](action.md). For example, `set(scores, { ada: 4, lin: 2 })` adds two map entries.
- `set(setObject, value)` adds `value` to a set.

Each form returns `void`. To add an observable field to a class instance, use [`extendObservable`](extend-observable.md).

## remove

`remove(target, key)` deletes a property, map entry or set member and returns `void`. For an array, the second argument is an index. The call removes one item with `splice(index, 1)`. To remove the first matching value, use [`array.remove(value)`](observable-array.md#additional-methods).
