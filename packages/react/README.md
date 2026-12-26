# @xmob/react

React 18 and 19 adapter for `@xmob/core`. Install it alongside the core and add `xmob()` next to `react()` in Vite. The plugin imports the adapter automatically.

```tsx
import { observable } from '@xmob/core';

const store = observable({ count: 0 });

export function Counter() {
  return <button onClick={() => store.count++}>{store.count}</button>;
}
```

For a model per mount, use `component` from `@xmob/core`. React renders the model immediately, including during SSR and hydration. Props update in place before paint. Unmounting destroys the scope.

Constructors and provider factories can run more than once. The plugin delays standalone constructor calls to `fetch`, `setTimeout` and `setInterval` until mount. Model subscriptions and the optional `onMount(signal)` method also wait for a committed view. React skips startup for discarded renders and Strict Mode trial mounts.

Use `onMount` for custom clients or when you need a timer handle. Return a cleanup function or use the supplied `AbortSignal`. Keep `{ fallback: ... }` for legacy views that require client-only construction. See [client work and SSR](https://github.com/js2me/xmob/blob/main/docs/scopes.md#server-rendering-and-client-work).

The package root also supports existing `mobx-react-lite` imports, including `observer`, via the plugin's `compat` setting. New views can use `observer` from `@xmob/core` with Vite. See [the shared JSX](https://github.com/js2me/xmob/blob/main/examples/file-list.tsx) and [migration guide](https://github.com/js2me/xmob/blob/main/docs/migration.md).
