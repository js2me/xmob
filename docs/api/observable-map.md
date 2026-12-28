# observable.map

`observable.map<K, V>(initial?, options?)` creates an `ObservableMap<K, V>`. Start empty or pass an object with string keys or an iterable of key-value pairs (`IObservableMapInitialValues<K, V>`).

Here `stock.get('tea')` subscribes to a key before it exists. Adding coffee does nothing to that subscription. Adding tea prints `3`, and deleting it prints `undefined`.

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

## What each read tracks {#methods-and-dependencies}

`ObservableMap` extends `Map` and keeps the original keys. By default, xmob [converts values recursively](observable.md#options). Pass `{ deep: false }` to keep the original values too.

| Read                                          | When the reader runs again                          |
| --------------------------------------------- | --------------------------------------------------- |
| `get(key)`                                    | A value appears, changes or disappears at this key. |
| `has(key)`                                    | The key appears or disappears.                      |
| `size`, `keys()`                              | The set of keys or their order changes.             |
| `values()`, `entries()`, `forEach`, iteration | An entry changes or the iteration order changes.    |

## merge and replace

- Use `merge(input)` for a partial update. It adds new keys and updates the ones you supply. Other keys stay in place.
- Use `replace(input)` for a full list. It removes keys missing from `input` and adopts its iteration order.

Both methods accept the same inputs as `observable.map`, group their writes and return the same map. In the example, `replace` only changes the order, so `get('tea')` and `has('tea')` subscribers stay idle. If all you need is a set of values, see [`observable.set`](observable-set.md).
