# Collections and snapshots

Choose an [array](api/observable-array.md) for ordered rows, a [map](api/observable-map.md) for lookup by ID and a [set](api/observable-set.md) for membership. Use plain objects for named fields. You can mutate all four in place.

## Arrays

```ts
import { observable } from '@xmob/core';

const paths = observable.array(['one.ts', 'two.ts']);
paths.push('three.ts');
paths[0] = 'renamed.ts';
paths.splice(1, 1);
paths.remove('three.ts'); // true
const removed = paths.replace(['new.ts']); // ['renamed.ts']
console.log(removed, paths.length);
paths.clear();
```

`remove(value)` removes the first match. `replace(values)` and `clear()` return the removed elements. Array reads share a collection dependency. Changing another index can rerun a reader. Mutating methods such as `splice` batch their writes.

## Maps and sets

```ts
import { autorun, observable } from '@xmob/core';

const files = observable.map<string, { lines: number }>();
const selected = observable.set<string>();
const stop = autorun(() => console.log(files.get('a')?.lines));

files.set('b', { lines: 4 });
files.set('a', { lines: 2 });
files.get('a')!.lines++;
selected.add('a');
files.merge({ c: { lines: 5 } });
selected.replace(['b', 'c']);
stop();
```

The output is `undefined`, `2`, then `3`. A read of a missing map key tracks its future value.

| Read                                       | What invalidates it                             |
| ------------------------------------------ | ----------------------------------------------- |
| `map.get(id)`                              | Insert, replace or remove the value at that key |
| `map.has(id)`                              | Add or remove that key                          |
| `map.size`, `map.keys()`                   | Add, remove or reorder keys                     |
| `map.values()`, `map.entries()`, iteration | Change an entry or the iteration order          |
| `set.has(id)`, `set.size`, iteration       | Change set membership                           |

`map.merge(entries)` keeps unrelated entries. `map.replace(entries)` removes absent keys and follows the new iteration order. Readers of `map.get(id)` and `map.has(id)` skip updates caused only by reordering. Replacing the value at an existing key updates readers of its value and preserves membership.

With deep conversion, a plain object inserted into a set can become a different object. Use stable IDs for membership or pass `{ deep: false }` to preserve item identity.

## Dynamic fields

```ts
import { autorun, keys, observable, remove, set } from '@xmob/core';

const filters = observable<Record<string, string>>({});
const stop = autorun(() => console.log(keys(filters), filters.owner));
filters.owner = 'Ada';
set(filters, { state: 'open', owner: 'Lin' });
remove(filters, 'owner');
stop();
```

Reading a missing field such as `filters.owner` tracks that specific key. Adding `filters.state` leaves that reader idle. The expression `'owner' in filters` responds to adding and removing `owner`. Assigning a new value to an existing `owner` only affects value readers.

[`keys`, `values` and `entries`](api/collection-helpers.md) return arrays. `get` and `has` read a key. `set` can write one key, add a value to a set or apply a group of fields in a batch. `remove` deletes an object property, map key or set value. For an array it splices out the given index.

## Convert to plain data

```ts
import { observable, toJS } from '@xmob/core';

const selection = observable({ paths: new Set(['README.md']) });
const copy = toJS(selection);
selection.paths.add('index.ts');

console.log(copy.paths.size); // 1
console.log(JSON.stringify({ paths: [...copy.paths] }));
```

[`toJS`](api/to-js.md) unwraps boxes and computed values. It copies enumerable own string fields of observable objects, observable arrays, maps and sets. Non-observable objects pass through by reference. Map keys retain their identity and back-references in an observable graph are preserved.

For JSON, explicitly encode maps and sets, omit cycles and select the fields you want to send. Getters, prototype methods and non-enumerable accessors need explicit handling.
