# Collections and snapshots

A file list might use an [array](api/observable-array.md) for display order, a [map](api/observable-map.md) to find a file by ID and a [set](api/observable-set.md) to remember which IDs are selected. A plain object works well for named filters such as `owner`. You can change all four in place.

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

`remove` deletes the first matching item and tells you whether it found one. Here `replace` takes out the last remaining path, `renamed.ts`, and puts `new.ts` in its place. Both `replace` and `clear` return the items they removed.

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

The first read of `files.get('a')` returns `undefined` and subscribes to that key. Adding `b` has no effect on the log. Adding `a` prints `2`, then changing its `lines` field prints `3`.

| What the code reads                        | What triggers an update                      |
| ------------------------------------------ | -------------------------------------------- |
| `map.get(id)`                              | A value is added, changed or removed at `id` |
| `map.has(id)`                              | The key appears or disappears                |
| `map.size`, `map.keys()`                   | Keys change or move                          |
| `map.values()`, `map.entries()`, iteration | An entry changes or moves                    |
| `set.has(id)`, `set.size`, iteration       | Items enter or leave the set                 |

Use `map.merge(entries)` to update just the supplied keys. Use `map.replace(entries)` when the input describes the whole map. It drops missing keys and adopts the new order. A change in key order won’t trigger subscribers to `get(id)` or `has(id)`. Replacing the value at an existing key affects `get(id)`, while `has(id)` stays true.

A set can wrap a plain object when you add it. If you later look it up by the original reference, you may not find it. Store IDs instead, or pass `{ deep: false }` to keep the original objects.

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

This `autorun` reads both `keys(filters)` and `filters.owner`. Adding `state` changes the key list. A reaction that read only `filters.owner` would ignore that addition. To track just whether `owner` exists, read `'owner' in filters`. Changing `'Ada'` to `'Lin'` leaves that check true.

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

The snapshot still has one path after we add `index.ts` to the original set. [`toJS`](api/to-js.md) unwraps boxes and computed values, copies observable arrays, maps and sets, and copies an observable object’s own enumerable string keys. It keeps map keys and non-observable objects by reference and preserves cycles between observable objects.

For JSON, choose the fields you need, break cycles and convert maps and sets to a format the receiver understands. Here we turn `paths` into an array. Include getter results explicitly if you need them. Prototype methods and non-enumerable accessors won’t appear in the output.
