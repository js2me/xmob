# @xmob/react

React 18 and 19 adapter for `@xmob/core`. Install it alongside the core and add `xmob()` next to `react()` in Vite. The plugin imports the adapter automatically.

```tsx
import { observable } from '@xmob/core';

const store = observable({ count: 0 });

export function Counter() {
  return <button onClick={() => store.count++}>{store.count}</button>;
}
```

For a model per mount, use `component` from `@xmob/core`. React creates the model after commit, updates props before paint and destroys the scope on unmount. The optional `fallback` is shown before commit and during SSR. Regular function components render on the server with a static snapshot.

The package root also supports existing `mobx-react-lite` imports, including `observer`, via the plugin's `compat` setting. New views can use `observer` from `@xmob/core` with Vite. See [the shared JSX](https://github.com/js2me/xmob/blob/main/examples/file-list.tsx) and [migration guide](https://github.com/js2me/xmob/blob/main/docs/migration.md).
