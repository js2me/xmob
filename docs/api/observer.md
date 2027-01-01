# observer

`observer(view)` from `@xmob/core` takes a function component and keeps its TypeScript signature. The [`xmob()` plugin for Vite](/vite.md#tracking-jsx) selects the React or Solid implementation. Without that step the core export throws [xmob 1](/errors/1.md).

```tsx
import { observable, observer } from '@xmob/core';

const unread = observable.box(2);

export const Inbox = observer(() => (
  <button onClick={() => unread.set(0)}>Unread {unread.get()}</button>
));
```

Every `Inbox` shares the module’s `unread` value. Clicking one button changes every label from `Unread 2` to `Unread 0`. For independent counters, use [`component`](component.md).

## React

In React, `observer` from `@xmob/react` wraps the component in `memo` and tracks observable reads during render. Changing `unread` renders `Inbox` again even if props stay the same.

The plugin recognizes most JSX functions automatically. Use [`observer` explicitly](/react.md#explicit-tracking) when the function has no JSX for the plugin to recognize, as in `observer(() => String(unread.get()))`.

## Solid

In Solid, `observer` returns the original `view`. Read observable values in [reactive JSX expressions](/solid.md#keep-reads-inside-reactive-expressions) or functions they call. If you write `const count = unread.get()` during setup, `count` stays at `2` even after the click.
