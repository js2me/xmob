# Collections and snapshots

Use an [array](api/observable-array.md) for indexed access, a [map](api/observable-map.md) for lookup by key and a [set](api/observable-set.md) for unique values. Plain objects work for named fields. All four support in-place updates.

## Edit an array in place {#arrays}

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

`remove` deletes the first matching item and returns `true`, or `false` if it found no match. Both `replace` and `clear` return the items they removed.

xmob tracks the array as a whole. Reading `paths[0]` can make a reaction run again when another index changes. A call such as `splice` groups its writes so the reaction only sees the finished array.

## Which changes does a Map or Set report? {#maps-and-sets}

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

The first run of `autorun` prints `undefined`. Adding key `'b'` doesn’t trigger it. When `'a'` appears, the reaction prints `2` and starts tracking `lines`. After `lines++` it prints `3`.

| What the code reads                        | What triggers an update                                                                             |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `map.get(id)`                              | A value is added, changed or removed at `id`                                                        |
| `map.has(id)`                              | The key appears or disappears                                                                       |
| `map.size`, `map.keys()`                   | Keys change or move                                                                                 |
| `map.values()`, `map.entries()`, iteration | An entry changes or moves                                                                           |
| `set.has(id)`, `set.size`, iteration       | Items enter or leave the set, or [`replace`](api/observable-set.md#methods-and-tracking) refills it |

Use `map.merge(entries)` to update just the supplied keys. Use `map.replace(entries)` when the input describes the whole map. It drops missing keys and adopts the new order.

By default, a set stores an observable copy of a plain object. Calling `set.has` with the original reference returns `false`. Store IDs or pass `{ deep: false }` to keep the original objects.

## Fields that appear later {#dynamic-fields}

```ts
import { autorun, keys, observable, remove, set } from '@xmob/core';

const filters = observable<Record<string, string>>({});
const stop = autorun(() => console.log(keys(filters), filters.owner));
filters.owner = 'Ada';
set(filters, { state: 'open', owner: 'Lin' });
remove(filters, 'owner');
stop();
```

`filters.owner` tracks a value, `'owner' in filters` tracks the presence of a key and `keys(filters)` tracks the set of keys. Only the last expression reacts to adding an unrelated key.

[`keys`, `values` and `entries`](api/collection-helpers.md) give you arrays. `get` reads a value and `has` checks for a key. `set` can write one field, update several together or add a value to a set. `remove` deletes a field, a map entry or a set member. On arrays it closes the gap after removing an item by index.

## Take a snapshot with toJS {#convert-to-plain-data}

```ts
import { observable, toJS } from '@xmob/core';

const selection = observable({ paths: new Set(['README.md']) });
const copy = toJS(selection);
selection.paths.add('index.ts');

console.log(copy.paths.size); // 1
console.log(JSON.stringify({ paths: [...copy.paths] }));
```

Even after you add `'index.ts'` to `selection.paths`, the snapshot still contains only `'README.md'`.

[`toJS`](api/to-js.md) unwraps boxes and computed values, copies observable arrays, maps and sets, and copies an observable object’s own enumerable string keys. It keeps map keys and non-observable objects by reference and preserves cycles between observable objects.

For JSON, choose the fields you need, break cycles and convert maps and sets to a format the receiver understands. Include getter results explicitly if you need them. Prototype methods and non-enumerable accessors won’t appear in the output.
