# createAtom

`createAtom(name, onObserved?, onUnobserved?)` returns an `IAtom` that connects an external value to xmob. Your code stores the value. The atom records who reads it and lets them know when it changes.

In this example `width` is an ordinary variable. `readWidth()` records a read, and `size.reportChanged()` tells `autorun` to read the new width.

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

## IAtom

Pass a string name and, optionally, two `Lambda` callbacks (`() => void`). Use `onObserved` to connect the source when the first reader subscribes. Close the connection in `onUnobserved` when the last reader leaves.

- Call `reportObserved(): boolean` in the getter. It records the read and returns `false` if nobody is tracking it.
- Call `reportChanged(): void` after updating the value to notify subscribers.

For an atom without callbacks, use `new Atom()`. See [how to track an element’s size](/atoms.md#connect-an-external-source) with `ResizeObserver` in a browser.

## getAtom

`getAtom(target, key?)` returns an existing `IAtom`. Pass a box, computed value or observable collection directly. For a field, pass the object and its key. If the field has no atom, xmob throws [xmob 5](/errors/5.md). You can check first with [`isObservableProp`](is-observable.md#properties).

## onBecomeObserved and onBecomeUnobserved

`onBecomeObserved(target, callback)` runs the callback when the first reader subscribes. To watch a field, pass its key as well, as in `onBecomeObserved(user, 'name', callback)`. `onBecomeUnobserved` accepts the same arguments and runs when the last reader leaves. Each call returns a function that removes just that listener.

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
