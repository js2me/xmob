# Getting started

xmob tracks which fields your code reads. Change a field and xmob knows which components to update.

For a TypeScript project without a UI framework, [`@xmob/core`](https://www.npmjs.com/package/@xmob/core) is all you need. After installing it, try the first [store example](stores.md). If you’re using React or Solid, skip to the instructions for your framework below.

```sh
npm install @xmob/core
```

## Set up React or Solid with Vite {#add-xmob-to-an-existing-app}

Install the packages for your framework. In `vite.config.ts`, put `xmob()` before your existing React or Solid plugin. xmob uses that plugin to work out which adapter to load.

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

## Try two counters {#create-a-counter}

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

Import `CounterButton` and render `<CounterButton />` twice, side by side. Click one button a few times. Its number goes up and the other stays at zero.

Each button gets its own `Counter`. The call to `makeAutoObservable(this)` lets xmob track `count`. The button reads it in JSX and writes to it in the click handler.

Want both buttons to show the same number? Put the count in a common parent and [inject the parent model](models.md#inject-a-parent-model). If you already have a MobX store, see [Migrating from MobX](migration.md).

## Run the file review example locally {#run-the-repository-examples}

The repository includes a small app for checking files off a list. With Node.js 24 and Corepack installed, run these commands from the repository root to start the React version.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev:react
```

Check one file. The remaining count drops by one. Click **Pending only** to hide that file. You can run `pnpm dev:solid` to see the same [JSX](../examples/file-list.tsx) and [models](../examples/review.ts) in Solid.

## Where to go next {#choose-the-next-step}

- [Live examples](examples.md) let you try both frameworks without installing anything.
- [Stores](stores.md) hold data that several components need. You can also use them in plain TypeScript.
- [Component models](models.md) keep state local to a component and let children access it.
- [Queries and mutations](queries.md) cache responses and keep the cache up to date after a save.
- [Modules](modules.md) let you load a plugin or panel on demand and disconnect it later.
- [Routing](routing.md) shows how to put filters in the URL and read them back as typed values.
- [Server rendering](ssr.md) covers the first HTML response and the code that runs once the component mounts in the browser.
- The [API reference](api.md) lists function signatures, options and return types.
