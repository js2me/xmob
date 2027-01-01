# comparer

Pass a comparison function as `equals` to [`computed`](computed.md), [`reaction`](reaction.md) or [`observable.box`](observable-box.md) to decide which changes matter.

When `cart.count` goes from `1` to `2`, the function returns a new array with the same elements, `['tea', true]`. Since `comparer.shallow` considers the two arrays equal, the effect waits until the item sells out.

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

## Choose a comparison {#functions}

All four functions implement `IEqualsComparer<T> = (previous: T, next: T) => boolean`. If they return `true`, `computed` and `observable.box` keep the old value and `reaction` skips the effect. You can write your own comparison. Reads inside it are [untracked](untracked.md).

- `comparer.default` (`compareDefault`) uses `Object.is`. It treats `NaN` as equal to itself and distinguishes `0` from `-0`.
- `comparer.identity` (`compareIdentity`) uses `===`. It treats two `NaN` values as different and the two zeros as equal.
- `comparer.shallow` (`compareShallow`) looks one level deep. Nested objects match only if both references point to the same object.
- `comparer.structural` (`compareStructural`) follows nested values and compares their contents.

## How collections compare {#collection-equality}

Both `shallow` and `structural` compare objects by enumerable string keys and arrays by position. Iteration order matters for maps and sets. Map keys must match by identity, including in a structural comparison. Dates match by timestamp and regular expressions by their string representation.

Comparing an object with itself after a mutation can’t recover the old values. Return the field you care about or build a fresh snapshot, as in the example above.
