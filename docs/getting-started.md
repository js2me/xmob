# Getting started

xmob tracks which fields your code reads. Change a field and xmob knows which components to update.

For [React](#react), [Solid](#solid), or [Vue](#vue), jump to the Vite setup for your framework. For state management in plain TypeScript, install [`@xmob/core`](https://www.npmjs.com/package/@xmob/core) and [create a store](stores.md).

```sh
npm install @xmob/core
```

The minified and gzipped `@xmob/core` bundle is [under 8 KB](testing.md#bundle-size). That includes dependency injection but excludes framework adapters.

## Set up React, Solid, or Vue with Vite {#add-xmob-to-an-existing-app}

In an existing Vite project, install the packages for your framework. Add `xmob()` to `vite.config.ts` as shown below. It detects the framework plugin and loads the corresponding adapter.

### React

```sh
npm install @xmob/core @xmob/react
npm install -D @xmob/vite-plugin
```

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), react()] });
```

### Solid

```sh
npm install @xmob/core @xmob/solid
npm install -D @xmob/vite-plugin
```

```ts
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), solid()] });
```

### Vue

```sh
npm install @xmob/core @xmob/vue
npm install -D @xmob/vite-plugin
```

```ts
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), vue()] });
```

See [Vue](vue.md) for a component that filters a list of files.

## One model per component instance {#create-a-counter}

Save this as `CounterButton.tsx`. The same file works in both React and Solid.

```tsx
import { component, makeAutoObservable } from '@xmob/core';

class Counter {
  count = 0;

  constructor() {
    makeAutoObservable(this);
  }
}

export const CounterButton = component(Counter, (counter) => (
  <button onClick={() => counter.count++}>{counter.count}</button>
));
```

Render two copies of `<CounterButton />`. Click the first button twice. It shows `2` while the second still shows `0`.

Each button has its own `Counter`. Calling `makeAutoObservable(this)` makes `count` observable. A click increments `count` and updates only that button. Both counters keep their values across renders.

To share one instance, [get the model from a common parent](models.md#inject-a-parent-model). For existing MobX stores, see the [migration guide](migration.md).

<div id="run-the-repository-examples"></div>

## Where to go next {#choose-the-next-step}

- [Live examples](examples.md) let you try React and Solid without installing anything.
- [Stores](stores.md) hold data that several components need. You can also use them in plain TypeScript.
- [Component models](models.md) keep state local to a component and let children access it.
- [Queries and mutations](queries.md) cache responses and keep the cache up to date after a save.
- [Modules](modules.md) support lazy loading and release local services and subscriptions on disconnect.
- [Routing](routing.md) covers reading and writing typed URL parameters.
- [Server rendering](ssr.md) covers the first HTML response and the code that runs once the component mounts in the browser.
- The [API](api.md) lists function signatures, options and return types.
