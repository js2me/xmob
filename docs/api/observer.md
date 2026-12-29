# observer

`observer(view)` from `@xmob/core` takes a function component and keeps its TypeScript signature. The [`xmob()` plugin for Vite](/vite.md#tracking-jsx) selects the React or Solid implementation. Without that step the core export throws [xmob 1](/errors/1.md).

```tsx
import { observable, observer } from '@xmob/core';

const unread = observable.box(2);

export const Inbox = observer(() => (
  <button onClick={() => unread.set(0)}>Unread {unread.get()}</button>
));
```

All instances of `Inbox` share the module-level `unread` value. Use [`component`](component.md) for state local to each instance.

## React

The plugin uses `observer` from `@xmob/react`. The returned component is memoized and tracks observable reads during render. A change to `unread` schedules another render even if the props stay the same.

The plugin recognizes most JSX functions automatically. Use [`observer` explicitly](/react.md#explicit-tracking) when the function has no JSX for the plugin to recognize, as in `observer(() => String(unread.get()))`.

## Solid

In Solid the plugin leaves the function unchanged. Read observable values in [reactive JSX expressions](/solid.md#keep-reads-inside-reactive-expressions) or functions they call. A primitive read once during setup keeps its initial value.
