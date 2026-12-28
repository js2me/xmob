# Reaction

`new Reaction(name, invalidate, onError?)` creates a manual tracker for a renderer or other integration. Call `track` to collect dependencies and arrange the next read yourself. For a subscription with automatic scheduling, use [`reaction`](reaction.md) or [`autorun`](autorun.md).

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

## Constructor

- `name: string` identifies the tracker.
- `invalidate: () => void` runs when a tracked dependency changes. Arrange another `track` call to read the latest values and resume tracking.
- `onError(error, reaction)` handles synchronous exceptions thrown while tracking. By default they propagate.

## Methods

| Method                  | Behavior                                                                                                                           |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `track<T>(fn: () => T)` | Replace the dependency list with the values read by `fn`. Returns the result or `undefined` when disposed or an error was handled. |
| `detach()`              | Release current subscriptions. A new `track` call can subscribe again.                                                             |
| `dispose()`             | Release subscriptions permanently. Later `track` calls skip the callback.                                                          |

The instance also supports `Symbol.dispose`. For manual notification from an external source, see [`createAtom`](create-atom.md).
