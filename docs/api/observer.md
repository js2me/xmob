# observer

`observer(view)` from `@xmob/core` takes a function component and keeps its TypeScript signature. The [`xmob()` plugin for Vite](/vite.md#tracking-jsx) selects the React or Solid implementation. Without that step the core export throws [xmob 1](/errors/1.md).

```tsx
import { observable, observer } from '@xmob/core';

const unread = observable.box(2);

export const Inbox = observer(() => (
  <button onClick={() => unread.set(0)}>Unread {unread.get()}</button>
));
```

Render two copies of `Inbox` and click either button. Both go from `Unread 2` to `Unread 0` because they share the module’s `unread` box. To give each copy its own state, use [`component`](component.md).

## React

The plugin uses `observer` from `@xmob/react`. The returned component is memoized and tracks observable reads during render. A change to `unread` schedules another render even if the props stay the same.

The plugin recognizes most JSX functions automatically. Use [`observer` explicitly](/react.md#explicit-tracking) when the function has no JSX for the plugin to recognize, as in `observer(() => String(unread.get()))`.

## Solid

The plugin leaves the function unchanged. Solid tracks `unread.get()` in the [JSX expression](/solid.md#keep-reads-inside-reactive-expressions) inside the button. If you read the count once during setup, the button keeps that initial number. Read it in JSX or in a function that JSX calls.
