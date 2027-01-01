# isObservable

`isObservable(value: unknown): boolean` recognizes observable objects, collections, boxes, computed values and atoms.

`isObservable(order.price)` checks the number `4`. To check whether xmob tracks the field, pass the object and key to `isObservableProp(order, 'price')`.

```ts
import { isComputedProp, isObservable, isObservableProp, observable } from '@xmob/core';

const order = observable({
  price: 4,
  get cents() {
    return this.price * 100;
  },
});

console.log(isObservable(order)); // true
console.log(isObservable(order.price)); // false, the number 4
console.log(isObservableProp(order, 'price')); // true
console.log(isObservableProp(order, 'cents')); // true
console.log(isComputedProp(order, 'cents')); // true
```

## Check a property without reading it {#properties}

- `isObservableProp(target, key)` recognizes stored observable fields and computed getters.
- `isComputedProp(target, key)` matches only computed getters.

Pass an object and a `PropertyKey`. Both checks return `false` for a missing property and neither invokes the getter. To get the field’s atom, call [`getAtom(target, key)`](create-atom.md#getatom).

For an [`ObservableMap`](observable-map.md), check membership with `map.has(key)`. The result of `isObservableProp(map, key)` can depend on subscriptions to that key.

## Identify a container {#containers}

These functions accept `unknown`. When a check succeeds, TypeScript narrows the type of the value.

| Guard                | Matches                                                     |
| -------------------- | ----------------------------------------------------------- |
| `isObservableObject` | [Records](observable.md#observable-object) and class stores |
| `isObservableArray`  | [Arrays](observable-array.md)                               |
| `isObservableMap`    | [Maps](observable-map.md)                                   |
| `isObservableSet`    | [Sets](observable-set.md)                                   |
| `isBoxedObservable`  | A writable [box](observable-box.md)                         |
| `isComputed`         | A [computed value](computed.md), including a writable one   |

```ts
import { computed, isBoxedObservable, isComputed, observable } from '@xmob/core';

const count = observable.box(2);
const doubled = computed(() => count.get() * 2);

console.log(isBoxedObservable(count), isComputed(doubled)); // true true
console.log(isComputed(doubled.get())); // false, the number 4
```

## Check a function {#functions}

Pass the function itself to `isAction(fn)` or `isFlow(fn)`. The first recognizes both explicit [actions](action.md) and actions inferred by xmob. The second checks for a [flow wrapper](flow.md). Each returns a boolean.

```ts
import { action, flow, isAction, isFlow } from '@xmob/core';

const save = action(() => 'saved');
const load = flow(function* () {
  yield Promise.resolve();
});

console.log(isAction(save), isFlow(load)); // true true
```

In a `catch` block, [`isFlowCancellationError(error)`](flow.md#cancellation) tells you whether the flow was cancelled.
