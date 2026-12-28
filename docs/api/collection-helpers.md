# Collection helpers

These functions from `@xmob/core` work across records, arrays, maps and sets. Reads of observable containers participate in [tracking](/collections.md).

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

`keys(target)`, `values(target)` and `entries(target)` return new arrays. Entries keep the stored values by reference. For a recursive snapshot, use [`toJS`](to-js.md).

Each pair contains the key followed by its value.

| Target | Entries                                           |
| ------ | ------------------------------------------------- |
| Record | `[key, value]` for each enumerable own string key |
| Array  | `[index, value]` with numeric indices             |
| Map    | `[key, value]` with the original map keys         |
| Set    | `[value, value]`                                  |

## get and has

- `get(target, key)` reads a property, index or map entry. A missing map entry returns `undefined`.
- `has(target, key)` uses `in` for objects and arrays, and `.has(key)` for maps and sets. It can distinguish a missing key from a key storing `undefined`.

## set

- `set(target, key, value)` assigns an object field, array element or map entry.
- `set(target, record)` writes the record's enumerable string entries in one [action](action.md).
- `set(setObject, value)` adds a member to a set.

All forms return `void`. On an existing class instance, use [`extendObservable`](extend-observable.md) to add an observable member.

## remove

`remove(target, key)` returns `void`. It deletes an object property, map entry or set member. For arrays it calls `splice(index, 1)`. To remove the first occurrence of a **value**, call [`array.remove(value)`](observable-array.md#additional-methods).
