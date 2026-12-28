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

After the element mounts, call `const stop = watchWidth(element)`. The first tracked call to `read()` starts `ResizeObserver`. When the browser reports a resize, `reportChanged()` tells `autorun` to read the width again. Call `stop()` when you’re done. The observer disconnects when the last subscriber leaves. Outside a tracked read, `reportObserved()` returns `false`.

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

`stop()` removes the reader, so the second callback logs `last reader left`. The two `off` functions remove the callbacks themselves.

## Schedule a render yourself {#drive-tracking-manually}

If you’re writing a renderer, `Reaction` lets you decide when to draw again. Here the callback queues `render` as a microtask. Every render must call `track` again so xmob knows which values the latest frame used.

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
