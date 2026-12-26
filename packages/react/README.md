# @xmob/react

React 18 and 19 bindings for `@xmob/core`.

Add `xmob()` to the Vite plugins next to `react()`. Read observable fields or signals directly during render.

```tsx
import { observable } from '@xmob/core';

const count = observable.box(0);

export function Counter() {
  return <button onClick={() => count.set(count.get() + 1)}>{count.get()}</button>;
}
```

## Manual integration

Use `observer` for function components without the transform. It supports `forwardRef`, memoizes the component and tracks reads via `useSyncExternalStore`.

```tsx
import { observer, useLocalObservable } from '@xmob/react';

export const Counter = observer(function Counter() {
  const state = useLocalObservable(() => ({
    count: 0,
    increment() {
      this.count++;
    },
  }));
  return <button onClick={state.increment}>{state.count}</button>;
});
```

`<Observer>{() => ...}</Observer>` or `<Observer render={() => ...} />` tracks a render callback. `useObserver(render)` runs the callback synchronously. Reads inside later callbacks, including event handlers, are outside the render subscription.

Server rendering uses a static snapshot. `enableStaticRendering(true)` explicitly disables subscriptions, and `isUsingStaticRendering()` reads the setting. Use request-local stores for SSR.

## Optional DI

Import `InjectorProvider`, `useInjector`, `useInject` and `useInput` from `@xmob/react/di`. An owned provider creates a child scope after commit and destroys it on unmount. Pass `injector={scope}` for an existing externally owned scope. Services are resolved lazily, so keep constructors free of render-time requests. See [the migration guide](https://github.com/js2me/xmob/blob/main/docs/migration.md).
