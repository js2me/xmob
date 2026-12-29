# Tracking external data {#custom-observables}

The browser already knows how wide an element is. To use that width in a reaction, connect `ResizeObserver` to xmob with `createAtom`. The atom tells xmob when someone reads the width and when it may have changed. The browser still holds the value.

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

After mount, call `const stop = watchWidth(element)`. One observer can serve all subscribers until the last one leaves. Call `stop()` when removing the element. An untracked read returns `false` from `reportObserved()` and won’t start the observer.

If the value is already observable, use `getAtom(target, key)` for a field or `getAtom(target)` for a box or computed value. If there’s no atom, you’ll get [xmob 5](errors/5.md). For a yes or no answer, use `isObservable`, `isObservableProp` or `isComputedProp`.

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

Stopping a reader leaves the lifecycle callbacks registered. Remove those separately if you no longer need to know when another subscriber arrives.

## Schedule a render yourself {#drive-tracking-manually}

Use `Reaction` when the renderer controls the timing of each frame. Call `track` on every render because the new frame may depend on different data.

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

For everyday subscriptions, [`autorun` and `reaction`](reactions.md) handle the next run and give you a stop function.
