# createAtom

`createAtom(name, onObserved?, onUnobserved?)` returns an `IAtom` that connects an external value to xmob. Your code stores the value. The atom records who reads it and lets them know when it changes.

```ts
import { autorun, createAtom } from '@xmob/core';

let width = 320;
const size = createAtom(
  'width',
  () => console.log('Start'),
  () => console.log('Stop'),
);

function readWidth() {
  size.reportObserved();
  return width;
}

const stop = autorun(() => console.log(readWidth())); // Start, 320
width = 640;
size.reportChanged(); // 640
stop(); // Stop
```

Assigning `width = 640` changes an ordinary variable. The console prints `640` when you call `size.reportChanged()`.

## IAtom

Pass a string name and, optionally, two `Lambda` callbacks (`() => void`). Use `onObserved` to connect the source when the first reader subscribes. Close the connection in `onUnobserved` when the last reader leaves.

- Call `reportObserved(): boolean` in `readWidth` to register the read. It returns `false` if you read the width outside a reaction.
- Call `reportChanged(): void` after updating the value to notify subscribers.

For an atom without callbacks, use `new Atom()`. See [how to track an element’s size](/atoms.md#connect-an-external-source) with `ResizeObserver` in a browser.

## getAtom

`getAtom(target, key?)` returns an existing `IAtom`. Pass a box, computed value or observable collection directly. For a field, pass the object and its key. If the field has no atom, xmob throws [xmob 5](/errors/5.md). You can check first with [`isObservableProp`](is-observable.md#properties).

In an `ObservableMap`, the atom for a key may exist only while a reaction tracks it. Use `map.has(key)` to check if the key exists.

## onBecomeObserved and onBecomeUnobserved

`onBecomeObserved(target, callback)` runs the callback when the first reader subscribes. To watch a field, pass its key as well, as in `onBecomeObserved(user, 'name', callback)`. `onBecomeUnobserved` accepts the same arguments and runs when the last reader leaves. Each call returns a function that removes just that listener. In this example, `stop()` stops the reaction and `offStart()` and `offEnd()` remove the listeners.

```ts
import { autorun, observable, onBecomeObserved, onBecomeUnobserved } from '@xmob/core';

const user = observable({ name: 'Ada' });
const offStart = onBecomeObserved(user, 'name', () => console.log('Start'));
const offEnd = onBecomeUnobserved(user, 'name', () => console.log('Stop'));

const stop = autorun(() => console.log(user.name)); // Start, Ada
stop(); // Stop
offStart();
offEnd();
```
