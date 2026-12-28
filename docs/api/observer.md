# observer

`observer(view)` from `@xmob/core` accepts a function component and preserves its TypeScript signature. [`xmob()` in Vite](/vite.md#tracking-jsx) selects the implementation for your framework. Calling this core export without the transform throws [xmob 1](/errors/1.md).

```tsx
import { observable, observer } from '@xmob/core';

const unread = observable.box(2);

export const Inbox = observer(() => (
  <button onClick={() => unread.set(0)}>Unread {unread.get()}</button>
));
```

The button shows `Unread 2` until clicked. All copies share the box declared at module scope. For a separate store per mount, use [`component`](component.md).

## React

The plugin binds `observer` to `@xmob/react`. It returns a memoized component that tracks observable reads during render. An update to a tracked value schedules a render, even if the props are unchanged.

Most JSX functions get automatic tracking. Use [explicit tracking](/react.md#explicit-tracking) for a function the plugin cannot identify, such as `observer(() => String(unread.get()))`.

## Solid

The plugin returns the original view unchanged for compatibility. Solid tracks `unread.get()` inside the button's [reactive JSX expression](/solid.md#keep-reads-inside-reactive-expressions). Reading it once in setup would capture a number that stays fixed. Keep the read in JSX or in a function called from JSX.
