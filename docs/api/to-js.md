# toJS

`toJS(value)` takes a snapshot of observable data. Use it to pass values to code that expects ordinary JavaScript objects and collections.

```ts
import { observable, toJS } from '@xmob/core';

const cart = observable({ items: [{ name: 'Tea' }], ids: new Set([1]) });
const snapshot = toJS(cart);

cart.items[0].name = 'Coffee';
cart.ids.add(2);
console.log(snapshot.items[0].name, snapshot.ids.size); // Tea 1
```

## Return value

| Input                                                     | Result                                                   |
| --------------------------------------------------------- | -------------------------------------------------------- |
| [Box](observable-box.md) or [computed value](computed.md) | The current `get()` result, recursively converted        |
| Observable object or class                                | A plain object with its enumerable own string properties |
| Observable array                                          | A new array preserving length and holes                  |
| Observable map                                            | A native `Map` with the original keys and copied values  |
| Observable set                                            | A native `Set` of copied values                          |
| Plain value                                               | The original value. Traversal stops here.                |

TypeScript infers `T` for `toJS(value: IComputedValue<T>)` and otherwise preserves the input type. At runtime the copy omits prototype methods and non-enumerable getters. Select those fields explicitly when exporting a class.

## Shared references

Repeated references and cycles in the observable graph are preserved. Plain objects stored with [`observable.ref`](observable.md#observable-ref) stay shared, even when their parent is copied.

```ts
import { observable, toJS } from '@xmob/core';

const file = { name: 'notes.md' };
const state = observable({ file }, { file: observable.ref });
console.log(toJS(state).file === file); // true
```

For JSON output, choose how to encode maps, sets and cycles before calling `JSON.stringify`.
