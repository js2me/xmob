# Reaction

Use `new Reaction(name, invalidate, onError?)` when a renderer needs to schedule its own updates. Call `track` while rendering. When a dependency changes, xmob calls `invalidate` and your renderer decides when to read again. For automatic updates, use [`reaction`](reaction.md) or [`autorun`](autorun.md).

```ts
import { observable, Reaction } from '@xmob/core';

const label = observable.box('Draft');
const view = new Reaction('Title', () => queueMicrotask(render));

function render() {
  view.track(() => console.log(label.get()));
}

render(); // Draft
label.set('Saved');
await Promise.resolve(); // Saved
view.dispose();
```

Initially `render()` prints `Draft`. After `label.set('Saved')`, `invalidate` queues `render` as a microtask. By the time `await Promise.resolve()` finishes, the console shows `Saved`.

## Constructor

- `name: string` identifies the reaction in diagnostics.
- `invalidate: () => void` runs when a dependency changes. Schedule another `track` call here to read the new values and collect dependencies again.
- `onError(error, reaction)` receives synchronous errors thrown inside `track`. Without a handler the error reaches the caller.

## Methods

| Method                  | Behavior                                                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `track<T>(fn: () => T)` | Runs `fn` and replaces the previous dependencies with the ones it reads. Returns its result, or `undefined` after disposal or an error handled by `onError`. |
| `detach()`              | Drops the current subscriptions. The next `track` call can subscribe again.                                                                                  |
| `dispose()`             | Stops the reaction permanently. Later calls to `track` skip `fn`.                                                                                            |

You can also stop the reaction with `view[Symbol.dispose]()`. To notify xmob when an external source changes, see [`createAtom`](create-atom.md).
