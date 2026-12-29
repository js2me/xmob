# Loading and unloading modules {#modular-architecture}

When you close a progress panel, its subscriptions should stop, but the app should keep counting files. `createModule()` gives the panel its own services and subscriptions so you can disconnect it in one call. The same API works for a background task, a plugin or a [microfrontend](#microfrontends).

## A plugin that logs progress {#connect-a-local-plugin}

Start with a plugin in the same file. It prints the number of reviewed files each time that number changes. You can run it without a UI or a separate build.

```ts
import { autorun, observable } from '@xmob/core';
import { createModule } from '@xmob/core/modules';

const reviewed = observable.box(0);
const modules = createModule();
const log = modules.connect('review-log', () => ({
  mount() {
    autorun(() => console.log(reviewed.get()));
  },
}));

await log.ready; // Prints 0.
reviewed.set(1); // Prints 1.
log.disconnect();
reviewed.set(2); // The count changes silently.
modules.destroy();
```

The log shows `0` and `1`. After `log.disconnect()` the count reaches `2` in the app, but the console stays quiet. The plugin created its [subscription](reactions.md) in `mount`, so the connection’s [injector](di.md) stopped it on disconnect. The app still owns `reviewed`.

## Load a panel only when it opens {#load-a-feature-on-demand}

A `ModuleLoader` can return a module immediately, as the logger does, or return a promise. With `import()` you can keep the panel in a separate file. Export `mount` and, if the panel needs its own services, `providers`.

Try the **Modules** tab in the [live examples](examples.md) or run `pnpm dev:modules` locally. You can also read the [progress panel code](examples.md#connect-a-module).

### Open and close the panel from the app {#connect-from-the-host}

The app registers `Workspace` once in its root injector. The app and panel both import the class from `workspace.ts`, so they use the same key to look up the current workspace.

```ts
// workspace.ts
export class Workspace {
  name = 'project-a';
}
```

```ts
// host.ts
import { createInjector } from '@xmob/core';
import { createModule } from '@xmob/core/modules';
import { Workspace } from './workspace.js';

const root = createInjector([Workspace]);
const modules = createModule(root);

export function openReview() {
  return modules.connect('review', () => import('./review.js')).ready;
}

export function closeReview() {
  modules.disconnect('review');
}

export function shutdown() {
  root.destroy();
}
```

<div id="mount-the-remote"></div>

### Give the panel its own service {#mount-the-module}

Call `await openReview()` to show the project name and `closeReview()` to remove the panel. Open it again and you’ll get a new `Review` with the same `Workspace`.

```ts
// review.ts
import { inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { Workspace } from './workspace.js';

class Review {
  workspace = inject.get(Workspace);
}

export const providers = [Review];

export function mount({ onDestroy }: ModuleContext) {
  const view = document.createElement('section');
  view.textContent = inject.get(Review).workspace.name;
  document.body.append(view);
  onDestroy(() => view.remove());
}
```

To open the panel with a route, connect it in [`afterOpen`](routing.md#load-data-or-connect-a-module). The module can [reuse the app’s query cache](queries.md#choose-the-cache-lifetime) or register a client of its own.

## What if the user closes the panel while it loads? {#readiness-and-cancellation}

`connect(id, load, providers?)` returns a `ModuleConnection` immediately. You can disconnect it before the loader finishes. Connecting the same ID twice gives you the pending or active connection. To load a new version, disconnect the old one first.

Each connection has a child injector. It registers the app’s providers from the third argument first, then the module’s exported `providers`. Once `connection.ready` resolves to `true` you can get a public service with `connection.injector.get(Token)`.

The loader receives an `AbortSignal`. Disconnecting during `import()` aborts the signal, skips `mount` and resolves `ready` to `false`. The file can still finish downloading. If startup fails, `ready` rejects, xmob releases registered resources and the ID becomes available for another attempt.

If `mount` is async, check `signal.aborted` after each `await` before touching the UI. Register cleanup with `onDestroy` as soon as you acquire a resource. You can also return a cleanup function from `mount`, directly or in a promise. If it arrives after disconnect, it runs straight away.

Use `disconnect(id)` or `connection.disconnect()` to close one connection. `modules.destroy()` closes them all and keeps the parent injector alive. Destroying the parent also closes its connections.

## Render the panel in React {#attach-a-component}

Rename `review.ts` to `review.tsx` and replace its contents with the code below. Add `<div id="review"></div>` to the host page. Passing the module’s injector to [`component`](models.md) lets `Panel` find the app’s `Workspace`.

```tsx
import { component, inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { createRoot } from 'react-dom/client';
import { Workspace } from './workspace.js';

class Panel {
  workspace = inject.get(Workspace);
}

export function mount({ injector }: ModuleContext) {
  const Page = component(Panel, (panel) => <h1>{panel.workspace.name}</h1>, { injector });
  const root = createRoot(document.getElementById('review')!);
  root.render(<Page />);
  return () => root.unmount();
}
```

The cleanup function calls `root.unmount()` when you disconnect this panel. Other modules keep running.

## Microfrontends

A separately deployed panel still connects through `connect` and exports `mount`. The app can load it through a module federation runtime or its own registry. The app chooses the URL, decides what to cache and handles retries.

### Share a service across separate builds {#independent-bundles}

If each build includes its own `Workspace` class, the two constructors are different [injection tokens](di.md#resolve-dependencies). Two calls to `new InjectionToken('name')` also give you different keys. Agree on a versioned string and a value type so both builds can declare the same shared token.

```ts
import { InjectionToken } from '@xmob/core';

export const SharedWorkspace = InjectionToken.shared<{ name: string }>('review/v1/workspace');
export const Target = InjectionToken.shared<HTMLElement>('review/v1/target');
```

Use the third argument of `connect` to pass the app’s existing workspace and the DOM element where the panel should render.

- Register `{ provide: SharedWorkspace, useExisting: Workspace }`. In the panel, read it with `workspace = inject.get(SharedWorkspace)`.
- Register `{ provide: Target, useValue: container }`. In `mount`, call `createRoot(inject.get(Target))`.

Share a single copy of the core and of each framework and adapter where possible. Compatible copies of xmob in one JavaScript realm use versioned symbols to share tracking and the current synchronous injection context. Each root injector remains separate. Across windows, workers or incompatible versions, exchange messages or data snapshots.

The current core uses version 4 of the dependency graph protocol. It keeps field metadata on each instance and reuses dependency maps across reads. Older protocols use separate reaction queues and injection contexts. If the builds share observables or injectors, [rebuild and deploy them together](migration.md#upgrading-independent-bundles).

The [integration test](../tests/microfrontends.test.ts) builds the [React app](../tests/fixtures/host.tsx) and [Solid panel](../tests/fixtures/remote.tsx) separately. Increment the shared counter from either side and reconnect the panel. The shared count survives, while the panel’s own count starts at zero.
