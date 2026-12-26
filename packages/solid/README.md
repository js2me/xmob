# @xmob/solid

Solid 1.9 adapter for `@xmob/core`. Install it alongside the core and add `xmob()` next to `solid()` in Vite. The plugin connects observable reads to Solid's external source API before JSX modules run.

```tsx
import { observable } from '@xmob/core';

const store = observable({ count: 0 });

export function Counter() {
  return <button onClick={() => store.count++}>{store.count}</button>;
}
```

Keep reads in reactive JSX expressions. A primitive captured during setup is a snapshot. Use `component` from `@xmob/core` for a local model. Its props update in place and its scope closes with the Solid owner.

Existing `mobx-solid` imports can use the plugin's `compat` setting. See [the shared JSX](https://github.com/js2me/xmob/blob/main/examples/file-list.tsx) and [migration guide](https://github.com/js2me/xmob/blob/main/docs/migration.md).
