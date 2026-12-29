# @xmob/solid

Solid 1.9 adapter for `@xmob/core`. In an existing Solid project with Vite 6, 7 or 8, run

```sh
npm install @xmob/core @xmob/solid
npm install -D @xmob/vite-plugin
```

Add `xmob()` alongside `solid()` in `vite.config.ts`.

```ts
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), solid()] });
```

The plugin connects observable reads to Solid's external source API before JSX modules run.

```tsx
import { observable } from '@xmob/core';

const store = observable({ count: 0 });

export function Counter() {
  return <button onClick={() => store.count++}>{store.count}</button>;
}
```

Keep reads in reactive JSX expressions. A primitive captured during setup is a snapshot. Use `component` from `@xmob/core` for a local model. Its props update in place and its scope closes with the Solid owner.

Configure dependencies on the model class with [`@inject.model({ injector: root, providers: [Cart] })`](https://github.com/js2me/xmob/blob/main/examples/models/app.tsx). To defer model creation until client mount, use [`component(Model, view, { fallback: Loader })`](https://github.com/js2me/xmob/blob/main/examples/models/viewport.tsx). Solid passes the component props to `Loader` during SSR and hydration. For custom JSX, use `fallback: () => <Loader />` so each mount creates its own placeholder.

The server renders the model without starting constructor subscriptions or the optional `onMount(signal)` method. With `xmob()`, standalone constructor calls to `fetch`, `setTimeout` and `setInterval` also wait for client mount. Model cleanup aborts requests and clears timers. Use `onMount` for custom clients or when you need a timer handle. See [client work and SSR](https://github.com/js2me/xmob/blob/main/docs/ssr.md).

In a nested JSX function, import `inject` from `@xmob/core` and call [`const model = inject.get(Model)`](https://github.com/js2me/xmob/blob/main/docs/models.md#inject-a-parent-model). It returns the nearest matching model. Use the captured model in event handlers.

Existing `mobx-solid` imports can use the plugin's `compat` setting. The `obs` helper is deprecated. With `xmob()`, read observables directly in JSX or use Solid's `createMemo` for derived values. See [the shared JSX](https://github.com/js2me/xmob/blob/main/examples/file-list.tsx) and [migration guide](https://github.com/js2me/xmob/blob/main/docs/migration.md).
