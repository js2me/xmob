# Custom observables

Use `createAtom` when another library already owns the data and exposes a subscription. Report reads in your getter and report changes from the external event. xmob handles the subscribers.

## Connect an external source

```ts
import { autorun, createAtom } from '@xmob/core';

export function watchWidth(element: HTMLElement) {
  const resize = new ResizeObserver(() => width.reportChanged());
  const width = createAtom(
    'element width',
    () => resize.observe(element),
    () => resize.disconnect(),
  );

  function read() {
    width.reportObserved();
    return element.clientWidth;
  }

  return autorun(() => console.log(read()));
}
```

Call `watchWidth(element)` in the browser after mount and retain the disposer it returns. The first tracked read starts the observer. Disposing the last reader disconnects it. Calling `reportObserved()` outside tracking returns `false`.

`getAtom(target, key?)` retrieves an existing atom. Use a property name for a field and pass a box or computed value directly. A missing atom throws [`No observable` (xmob 5)](errors/5.md). To test a value first, use `isObservable`, `isObservableProp` or `isComputedProp`.

## Listen to an existing observable

```ts
import { autorun, observable, onBecomeObserved, onBecomeUnobserved } from '@xmob/core';

const state = observable({ count: 0 });
const offStart = onBecomeObserved(state, 'count', () => console.log('first reader'));
const offEnd = onBecomeUnobserved(state, 'count', () => console.log('last reader left'));
const stop = autorun(() => console.log(state.count));
stop();
offStart();
offEnd();
```

Each listener returns an unsubscribe function. Stop the reader and remove any listeners that the owner installed.

## Drive tracking manually

A renderer can use `Reaction` to control when a read is repeated. The invalidation callback must arrange the next `track` call to refresh the dependencies.

```ts
import { observable, Reaction } from '@xmob/core';

const count = observable.box(0);
const view = new Reaction('label', () => queueMicrotask(render));

function render() {
  view.track(() => console.log(count.get()));
}

render();
count.set(1);
await Promise.resolve();
view.dispose();
```

For application code, [`autorun` and `reaction`](reactions.md) already handle scheduling, tracking and disposal.
