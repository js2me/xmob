# Getting started

For plain TypeScript, install [`@xmob/core`](https://www.npmjs.com/package/@xmob/core) from npm and start with [observable stores](stores.md).

```sh
npm install @xmob/core
```

## Add xmob to an existing app

Choose your framework below. Keep its usual Vite plugin installed and add `xmob()` alongside it in `vite.config.ts`. The plugin loads the matching adapter automatically.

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

## Create a counter

The same component works with either configuration. Each mounted counter has its own model.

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

Save the component as `CounterButton.tsx`, import it into your app and render `<CounterButton />`. The plugin tracks the read of `counter.count` in JSX. Clicking the button changes the field and updates the text. For shared state, [inject a parent model](models.md#inject-a-parent-model). For an existing MobX application, see [the migration guide](migration.md).

## Run the repository examples

Use Node.js 24 and Corepack. From the repository root, install the workspace and start the React example.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev:react
```

Check a file and click **Pending only**. The list hides the checked file and updates the count. Run `pnpm dev:solid` to try the same [view](../examples/file-list.tsx) and [models](../examples/review.ts) in Solid.

## Choose the next step

- [Run the examples in your browser](examples.md) to compare React and Solid or reconnect a progress panel.
- [Create a store](stores.md) to share data between views or use xmob without JSX.
- [Give a view a model](models.md) to keep local state and inject a parent.
- [Use queries and mutations](queries.md) to share loaded data and update the cache after a save.
- [Connect a module](modules.md) to start and stop a plugin, a lazy panel or a microfrontend.
- [Declare routes](routing.md) and keep typed filters in the URL.
- [Set up server rendering](ssr.md) to render full HTML and start browser work on mount.
- [Look up an export](api.md) to check its signature, options and return value.
