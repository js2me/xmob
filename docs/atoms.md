# Tracking external data {#custom-observables}

To track an element’s width, connect `ResizeObserver` to xmob with [`createAtom`](api/create-atom.md). The atom keeps track of subscribers. Read the width directly from `element.clientWidth`.

## Watch an element’s width {#connect-an-external-source}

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

After mount, call `const stop = watchWidth(element)`. In `read`, the call to `width.reportObserved()` subscribes `autorun`. The first subscription starts `resize.observe(element)`. When the browser detects a resize, `width.reportChanged()` triggers another run.

Call `stop()` before removing the element. After the last reader leaves, xmob calls `resize.disconnect()`. Calling `read()` outside a reaction makes `reportObserved()` return `false` and leaves the observer idle.

Call `getAtom(target, key)` for a field or `getAtom(target)` for a `box` or `computed` value. If there’s no atom, you’ll get [xmob 5](errors/5.md). To check first, use [`isObservable`, `isObservableProp` or `isComputedProp`](api/is-observable.md).

## Detect the first and last subscriber {#listen-to-an-existing-observable}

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

The first read of `state.count` prints `first reader` and `0`. After `stop()` you’ll see `last reader left`. The callbacks stay registered until you call `offStart()` and `offEnd()`.

## Schedule a render yourself {#drive-tracking-manually}

Use [`Reaction`](api/reaction-class.md) to control when the UI updates. Call `track` on every render so xmob can collect the current dependencies.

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

Initially, `render()` prints `0`. After `count.set(1)`, the reaction queues `render` as a microtask. The next call prints `1`. Call `dispose()` to stop the reaction.

For everyday subscriptions, [`autorun` and `reaction`](reactions.md) handle the next run and give you a stop function.
