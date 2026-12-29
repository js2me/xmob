# @xmob/react

React 18 and 19 adapter for `@xmob/core`. In an existing React project with Vite 6, 7 or 8, run

```sh
npm install @xmob/core @xmob/react
npm install -D @xmob/vite-plugin
```

Add `xmob()` alongside `react()` in `vite.config.ts`.

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), react()] });
```

The plugin loads the adapter automatically and tracks observable reads in JSX.

```tsx
import { observable } from '@xmob/core';

const store = observable({ count: 0 });

export function Counter() {
  return <button onClick={() => store.count++}>{store.count}</button>;
}
```

For a model per mount, use `component` from `@xmob/core`. React renders the model immediately, including during SSR and hydration. Props update in place before paint. Unmounting destroys the scope.

Constructors and provider factories can run more than once. The plugin delays standalone constructor calls to `fetch`, `setTimeout` and `setInterval` until mount. Model subscriptions and the optional `onMount(signal)` method also wait for a committed view. React skips startup for discarded renders and Strict Mode trial mounts.

Use `onMount` for custom clients or when you need a timer handle. Return a cleanup function or use the supplied `AbortSignal`. See [client work and SSR](https://github.com/js2me/xmob/blob/main/docs/ssr.md).

Configure dependencies on the model class with [`@inject.model({ injector: root, providers: [Cart] })`](https://github.com/js2me/xmob/blob/main/examples/models/app.tsx). The third argument of `component` accepts only `fallback`. With [`{ fallback: Loader }`](https://github.com/js2me/xmob/blob/main/examples/models/viewport.tsx), React passes the component props to `Loader` during SSR and hydration and creates the model after client mount. You can also use a JSX element, a string or `null`.

In a nested JSX function, import `inject` from `@xmob/core` and call [`const model = inject.get(Model)`](https://github.com/js2me/xmob/blob/main/docs/models.md#inject-a-parent-model). It returns the nearest matching model. Use the captured model in event handlers.

The package root also supports existing `mobx-react-lite` imports, including `observer`, via the plugin's `compat` setting. New views can use `observer` from `@xmob/core` with Vite. See [the shared JSX](https://github.com/js2me/xmob/blob/main/examples/file-list.tsx) and [migration guide](https://github.com/js2me/xmob/blob/main/docs/migration.md).
