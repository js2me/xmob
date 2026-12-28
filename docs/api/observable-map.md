# observable.map

`observable.map<K, V>(initial?, options?)` returns an `ObservableMap<K, V>`. Supply a record with string keys or any iterable of key-value pairs (`IObservableMapInitialValues<K, V>`). The default is an empty map.

```ts
import { autorun, observable } from '@xmob/core';

const stock = observable.map<string, number>();
const stop = autorun(() => console.log(stock.get('tea'))); // undefined

stock.set('coffee', 4); // no output
stock.merge({ tea: 3 }); // 3
stock.replace({ tea: 3, coffee: 4 }); // only the order changed
stock.delete('tea'); // undefined
stop();
```

## Methods and dependencies

The result extends `Map`. Keys keep their identity. Values undergo [deep conversion](observable.md#options) by default. Use `{ deep: false }` to store values as supplied.

| Read                                          | What triggers readers                                                        |
| --------------------------------------------- | ---------------------------------------------------------------------------- |
| `get(key)`                                    | Insert, replace or remove that entry, even if the key was initially missing. |
| `has(key)`                                    | Add or remove that key.                                                      |
| `size`, `keys()`                              | Add, remove or reorder keys.                                                 |
| `values()`, `entries()`, `forEach`, iteration | Change an entry or the iteration order.                                      |

## merge and replace

- `merge(input)` adds or updates the supplied entries and keeps all other keys.
- `replace(input)` removes missing keys and follows the input's iteration order.

Both accept the same input as the factory, batch their changes and return the map. Reordering alone leaves `get` and `has` readers idle. To track only membership across a collection, see [`observable.set`](observable-set.md).
