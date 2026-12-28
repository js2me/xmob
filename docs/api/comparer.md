# comparer

Choose when two values count as equal. Pass a function to the `equals` option of [`computed`](computed.md), [`reaction`](reaction.md) or [`observable.box`](observable-box.md).

```ts
import { comparer, observable, reaction } from '@xmob/core';

const cart = observable({ item: 'tea', count: 1 });
const stop = reaction(
  () => [cart.item, cart.count > 0],
  ([item, available]) => console.log(item, available),
  { equals: comparer.shallow },
);

cart.count = 2; // same pair, no output
cart.count = 0; // tea false
stop();
```

## Functions

Each function has the signature `IEqualsComparer<T> = (previous: T, next: T) => boolean`. A return value of `true` suppresses the update. Reads inside a custom comparer are [untracked](untracked.md).

- `comparer.default` (`compareDefault`) uses `Object.is`. Two `NaN` values compare equal, and `0` differs from `-0`.
- `comparer.identity` (`compareIdentity`) uses `===`. Two `NaN` values differ, and `0` equals `-0`.
- `comparer.shallow` (`compareShallow`) compares one level of entries. Nested objects must share identity.
- `comparer.structural` (`compareStructural`) compares nested values recursively.

## Collection equality

Shallow and structural comparisons use enumerable string keys for records, positions for arrays, and key lookup for maps. Set entries are compared in iteration order. Dates compare by time and regular expressions by their string form.

Use these checks with successive snapshots. Mutating an object and comparing it with itself always yields equality. To observe a specific change, return the field or a fresh selection of fields.
