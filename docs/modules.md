# Loading and unloading modules {#modular-architecture}

`createModule()` manages connections to plugins, background tasks and [microfrontends](#microfrontends). Each connection has its own injector. Disconnecting releases its services and subscriptions.

## Connecting a local plugin {#connect-a-local-plugin}

The `review-log` plugin prints the number of reviewed files in the console. It needs no UI or separate build.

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

Calling `log.disconnect()` closes the module’s [injector](di.md) and stops the [subscription](reactions.md) created in `mount`. After `reviewed.set(2)`, the counter holds `2` and the plugin prints nothing.

## Loading a module on demand {#load-a-feature-on-demand}

A `ModuleLoader` can return a module or a promise. Use `import()` to defer loading until `connect`. Export `mount` and any local `providers` from the module.

Try [the two counters](examples.md#connect-a-module) to see what resets when a module reconnects, or run `pnpm dev:modules` locally.

### Connecting from the host application {#connect-from-the-host}

The host and module must use the same constructor as the `Workspace` token. Importing it from the same file in a single build gives both access to the instance registered in the root injector.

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

### Module-local providers {#mount-the-module}

Calling `openReview()` loads the `review` module, registers its `Review` service and displays `project-a`. Calling `closeReview()` removes the element and releases the service. Reconnecting creates a new `Review` and reuses the root `Workspace` instance.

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

To tie a connection to a route, connect the module in [`afterOpen`](routing.md#load-data-or-connect-a-module) and return `connection.disconnect`. The module can [reuse the app’s query cache](queries.md#choose-the-cache-lifetime) or register its own client.

## Connection readiness and cancellation {#readiness-and-cancellation}

`connect(id, load, providers?)` returns a `ModuleConnection` immediately. Calls with the same `id` reuse the pending or active connection. Disconnect before loading a new version.

Each connection has a child injector. It registers the providers from the third argument of `connect` first, then the module’s `providers` once it loads. The module can replace the app’s provider for the same token only before its first use.

If `connection.injector.get(Token)` resolves the app’s provider while the module loads, trying to replace it throws [xmob 9](errors/9.md). The module fails to start and `await connection.ready` throws.

If `await connection.ready` returns `true`, the module is ready and you can call `connection.injector.get(Token)`.

The loader receives an `AbortSignal`. Disconnecting during `import()` aborts the signal. Even if the file finishes downloading, xmob skips `mount` and `await connection.ready` returns `false`. If loading or startup fails, xmob releases registered resources and `await connection.ready` throws. You can retry with the same `id`.

If `mount` is async, check `signal.aborted` after each `await` before touching the UI. Register cleanup with `onDestroy` as soon as you acquire a resource. You can also return a cleanup function from `mount`, directly or in a promise. If it arrives after disconnect, it runs straight away.

Use `disconnect(id)` or `connection.disconnect()` to close one connection. `modules.destroy()` closes them all and keeps the parent injector alive. Destroying the parent also closes its connections.

## Mounting a React component {#attach-a-component}

Rename `review.ts` to `review.tsx` and replace its contents with the code below. Add `<div id="review"></div>` to the host page. Call `component` inside `mount` and pass the connection’s [parent injector](models.md#component-options).

```tsx
import { component, inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { createRoot } from 'react-dom/client';
import { Workspace } from './workspace.js';

export function mount({ injector }: ModuleContext) {
  class Panel {
    workspace = inject.get(Workspace);
  }

  const Page = component(Panel, (panel) => <h1>{panel.workspace.name}</h1>, { injector });
  const root = createRoot(document.getElementById('review')!);
  root.render(<Page />);
  return () => root.unmount();
}
```

## Microfrontends

An independently deployed module also exports `mount` and connects through `connect`. The host can use Module Federation or its own registry. It controls the URL, caching and retries.

### Share a service across separate builds {#independent-bundles}

If each build includes its own `Workspace` class, the constructors are different [injection tokens](di.md#resolve-dependencies). Two calls to `inject.token('name')` also give different tokens. Use the same versioned string and value type with `inject.token.shared` in both builds.

```ts
import { inject } from '@xmob/core';

export const SharedWorkspace = inject.token.shared<{ name: string }>('review/v1/workspace');
export const Target = inject.token.shared<HTMLElement>('review/v1/target');
```

The third argument of `connect` accepts providers for the existing `Workspace` instance and the target DOM element.

- Use `{ provide: SharedWorkspace, useExisting: Workspace }` to expose the same instance through `inject.get(SharedWorkspace)`.
- Register `{ provide: Target, useValue: container }`. In `mount`, call `createRoot(inject.get(Target))`.

Share a single copy of the core and of each framework and adapter where possible. Compatible copies of xmob in one JavaScript realm use versioned symbols to share tracking and the current synchronous injection context. Each root injector remains separate. Across windows, workers or incompatible versions, exchange messages or data snapshots.

The current core uses version 4 of the dependency graph protocol. It keeps field metadata on each instance and reuses dependency maps across reads. Older protocols use separate reaction queues and injection contexts. If the builds share observables or injectors, [rebuild and deploy them together](migration.md#upgrading-independent-bundles).

The [integration test](../tests/microfrontends.test.ts) builds the [React host](../tests/fixtures/host.tsx) and [Solid module](../tests/fixtures/remote.tsx) separately. Reconnecting resets module-local state and preserves shared state.
