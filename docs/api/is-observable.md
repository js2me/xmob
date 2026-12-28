# isObservable

`isObservable(value: unknown): boolean` checks whether a value is an xmob observable. It recognizes observable objects, collections, boxes, computed values and atoms. To check a **field**, pass the object and key to `isObservableProp`.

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

## Properties

- `isObservableProp(target, key)` returns `true` for an observable field or a computed getter.
- `isComputedProp(target, key)` returns `true` only for a computed getter.

Both take an object and a `PropertyKey`. A missing field returns `false`. Passing the key lets you check a getter without evaluating it. Use [`getAtom(target, key)`](create-atom.md#getatom) when you need the underlying atom.

## Containers

Each guard accepts an unknown value. A matching guard narrows its TypeScript type.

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

## Functions

Pass the function itself. `isAction(fn)` recognizes [actions](action.md) and inferred auto actions. `isFlow(fn)` recognizes [flow wrappers](flow.md). Both return a boolean.

```ts
import { action, flow, isAction, isFlow } from '@xmob/core';

const save = action(() => 'saved');
const load = flow(function* () {
  yield Promise.resolve();
});

console.log(isAction(save), isFlow(load)); // true true
```

To check a caught flow cancellation, use [`isFlowCancellationError(error)`](flow.md#cancellation).
