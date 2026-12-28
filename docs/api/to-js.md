# toJS

`toJS(value)` copies observable data into plain JavaScript objects and collections. After you take a snapshot of this cart, renaming the product and adding an ID leave the snapshot untouched.

```ts
import { observable, toJS } from '@xmob/core';

const cart = observable({ items: [{ name: 'Tea' }], ids: new Set([1]) });
const snapshot = toJS(cart);

cart.items[0].name = 'Coffee';
cart.ids.add(2);
console.log(snapshot.items[0].name, snapshot.ids.size); // Tea 1
```

## What gets copied {#return-value}

| Input                                                     | Result                                                                   |
| --------------------------------------------------------- | ------------------------------------------------------------------------ |
| [Box](observable-box.md) or [computed value](computed.md) | The result of `get()`, with the same rules applied to it                 |
| Observable object or class instance                       | A plain object containing its own enumerable properties with string keys |
| Observable array                                          | A new array with the same length and gaps at the same indices            |
| Observable map                                            | A native `Map` that reuses the keys and copies the values                |
| Observable set                                            | A native `Set` containing copies of the values                           |
| Non-observable value                                      | The original value. `toJS` stops here, even for a nested object.         |

TypeScript infers `T` for `toJS(value: IComputedValue<T>)` and otherwise keeps the input type. For a class instance, that type can include prototype methods and non-enumerable getters that the copy won’t have. Read any getter you need explicitly when exporting the data.

## Which references stay shared {#shared-references}

If two fields point to the same observable object, their copies point to the same copy. Cycles survive too. A plain object stored with [`observable.ref`](observable.md#observable-ref) stays shared with the original, as `file` does here.

```ts
import { observable, toJS } from '@xmob/core';

const file = { name: 'notes.md' };
const state = observable({ file }, { file: observable.ref });
console.log(toJS(state).file === file); // true
```

Before calling `JSON.stringify`, decide how to represent maps, sets and circular references in JSON.
