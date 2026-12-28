# createAtom

`createAtom(name, onObserved?, onUnobserved?)` returns an `IAtom`. Use it to connect external state to xmob. Your code owns the value and tells the atom when a read or change occurs.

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

Pass a string name and optional `Lambda` callbacks (`() => void`). The first active reader starts `onObserved`. After the last reader leaves, `onUnobserved` can release the resource.

- `reportObserved(): boolean` registers a read and returns `false` outside tracking. Call it in your getter.
- `reportChanged(): void` invalidates readers. Call it after updating the backing value.

`new Atom()` creates an atom without callbacks. For a browser example using `ResizeObserver`, see [custom observables](/atoms.md#connect-an-external-source).

## getAtom

`getAtom(target, key?)` returns the existing `IAtom` for a box, computed value, observable container or specific observable field. For a field, pass the owner and the key. A missing observable throws [xmob 5](/errors/5.md). To test first, use [`isObservableProp`](is-observable.md#properties).

## onBecomeObserved and onBecomeUnobserved

Use `onBecomeObserved(target, callback)` or `onBecomeObserved(target, key, callback)` for the first active reader. `onBecomeUnobserved` takes the same arguments and fires when the last reader leaves. Each returns a function that removes just that listener.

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
