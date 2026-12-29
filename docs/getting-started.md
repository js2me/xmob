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

Mounting `CounterButton` twice creates two independent `Counter` instances. Rerendering preserves each instance.

To share one instance, [get the model from a common parent](models.md#inject-a-parent-model). For existing MobX stores, see the [migration guide](migration.md).

<div id="run-the-repository-examples"></div>

## Where to go next {#choose-the-next-step}

- [Live examples](examples.md) let you try both frameworks without installing anything.
- [Stores](stores.md) hold data that several components need. You can also use them in plain TypeScript.
- [Component models](models.md) keep state local to a component and let children access it.
- [Queries and mutations](queries.md) cache responses and keep the cache up to date after a save.
- [Modules](modules.md) support lazy loading and release local services and subscriptions on disconnect.
- [Routing](routing.md) covers reading and writing typed URL parameters.
- [Server rendering](ssr.md) covers the first HTML response and the code that runs once the component mounts in the browser.
- The [API reference](api.md) lists function signatures, options and return types.
