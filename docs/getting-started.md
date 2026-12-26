# Getting started

Use Node.js 24 and Corepack. From the repository root, install the workspace and start the React example.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev:react
```

Check a file and click **Pending only**. The list hides the checked file and updates the count. Run `pnpm dev:solid` to try the same [view](../examples/file-list.tsx) and [models](../examples/review.ts) in Solid.

## Add xmob to an existing app

Build local packages from the xmob checkout.

```sh
pnpm build
pnpm -r pack --pack-destination "$PWD/packs"
```

For plain TypeScript, install only the core archive and start with [observable stores](stores.md). For a React app next to the checkout, install the core, adapter and build plugin.

```sh
pnpm add ../xmob/packs/xmob-core-*.tgz ../xmob/packs/xmob-react-*.tgz
pnpm add -D ../xmob/packs/xmob-vite-plugin-*.tgz
```

For Solid, replace `xmob-react-*.tgz` with `xmob-solid-*.tgz`. Keep the framework and its Vite plugin installed. Add `xmob()` to your `vite.config.ts` as shown below.

### React

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), react()] });
```

### Solid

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

## Choose the next step

- [Run the examples in your browser](examples.md) to compare React and Solid or disconnect a microfrontend.
- [Create a store](stores.md) to share data between views or use xmob without JSX.
- [Give a view a model](models.md) to keep local state and inject a parent.
- [Set up server rendering](ssr.md) to render full HTML and start browser work on mount.
- [Find an API by package](api.md) to check imports and available options.
