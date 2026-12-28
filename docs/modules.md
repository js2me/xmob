# Modular architecture

Use `createModule()` to start and stop a feature independently of the rest of the application. A module can run a background task, open a panel on demand or mount a [microfrontend](#microfrontends). Each connection owns its local services and subscriptions.

## Connect a local plugin

This plugin logs review progress. It runs in the same application and needs no UI or separate build.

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

The application owns `reviewed`. The plugin creates its [subscription](reactions.md) inside `mount`, where the connection's [injector](di.md) takes care of cleanup. Disconnecting stops the logger. Other features can still read the count.

## Load a feature on demand

A `ModuleLoader` can return a module directly, as above, or a promise. With `import()`, the file's `mount` function and optional `providers` export form the module. Try the **Modules** tab in the [live examples](examples.md) or run `pnpm dev:modules`. See the [progress panel source](examples.md#connect-a-module).

### Connect from the host

Put shared services in the parent injector. The application and the lazy feature can import the same class.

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

### Mount the module

Call `await openReview()` to load the panel and `closeReview()` to remove it. Each connection gets a fresh `Review`. Reconnecting reuses the application's `Workspace`.

```ts
// review.ts
import { inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { Workspace } from './workspace.js';

class Review {
  workspace = inject(Workspace);
}

export const providers = [Review];

export function mount({ onDestroy }: ModuleContext) {
  const view = document.createElement('section');
  view.textContent = inject(Review).workspace.name;
  document.body.append(view);
  onDestroy(() => view.remove());
}
```

Use [`afterOpen`](routing.md#load-data-or-connect-a-module) to tie a connection to a route. A module can also [share the application's query cache](queries.md#choose-the-cache-lifetime) or provide its own.

## Readiness and cancellation

- `connect(id, load, providers?)` returns a `ModuleConnection` immediately. Repeated calls with the same ID share the in-flight or active connection. Disconnect first to load a new version.
- Each connection owns one child injector. The optional third argument installs host bindings first. The loaded module can export `providers`. Access a module's public services with `connection.injector.get(Token)` after readiness.
- The loader receives an `AbortSignal`. Disconnecting during import resolves `ready` to `false` and prevents mounting. A successful mount resolves it to `true`. Failed startup rejects it, rolls back registered resources and frees the ID for retry.
- `mount` can return a cleanup function, directly or through a promise. Register each acquired resource with `onDestroy` as soon as possible. If a late mount returns a cleanup after disconnect, the host runs it immediately. Check `signal.aborted` after asynchronous work before changing the UI. A dynamic import itself can finish after cancellation.
- `disconnect(id)` or `connection.disconnect()` releases the resources for one connection. Call `destroy()` to close all connections and leave the parent injector alive. Destroying the parent also closes all connections.

## Attach a component

To render the same feature in React, replace `review.ts` with `review.tsx` and add `<div id="review"></div>` to the host page. Pass the module injector to [`component`](models.md) so the model can access the shared `Workspace`.

```tsx
import { component, inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { createRoot } from 'react-dom/client';
import { Workspace } from './workspace.js';

class Panel {
  workspace = inject(Workspace);
}

export function mount({ injector }: ModuleContext) {
  const Page = component(Panel, (panel) => <h1>{panel.workspace.name}</h1>, { injector });
  const root = createRoot(document.getElementById('review')!);
  root.render(<Page />);
  return () => root.unmount();
}
```

Disconnecting runs the returned cleanup and unmounts the UI. Other modules keep their own scopes.

## Microfrontends

A microfrontend uses the same `connect` and `mount` lifecycle. The loader can use a federation runtime or an application registry. The host chooses the URL and decides how to fetch, cache and retry the load.

### Independent bundles

If the host and the remote each bundle their own `Workspace` class, the constructors are different [injection tokens](di.md#resolve-dependencies). The same applies to two calls to `new InjectionToken('name')`. Agree on a versioned key and a value type instead. Both bundles can declare the same token independently.

```ts
import { InjectionToken } from '@xmob/core';

export const SharedWorkspace = InjectionToken.shared<{ name: string }>('review/v1/workspace');
export const Target = InjectionToken.shared<HTMLElement>('review/v1/target');
```

Pass the host's existing service and the target element as providers in the third argument to `connect`.

- The host binds `{ provide: SharedWorkspace, useExisting: Workspace }`. The remote's `Panel` reads it with `workspace = inject(SharedWorkspace)`.
- The host binds `{ provide: Target, useValue: container }`. The remote calls `createRoot(inject(Target))` in `mount`.

Prefer one copy of the core and one of each framework and adapter. Compatible xmob bundles in the same JavaScript realm share tracking and the synchronous injection context through versioned symbols. Their root injectors stay separate. Use messages or snapshots across windows, workers and incompatible runtime versions.

The current core uses graph protocol 4. It stores observable field metadata on the instance and reuses dependency maps between reads. Hosts and remotes using earlier protocols have separate reaction queues and injection contexts. [Rebuild and deploy them together](migration.md#upgrading-independent-bundles) when sharing observables or injectors.

The [integration test](../tests/microfrontends.test.ts) builds a [React host](../tests/fixtures/host.tsx) and a [Solid remote](../tests/fixtures/remote.tsx) independently. Both can increment the same observable counter. After reconnecting, the remote retains the host's value and starts its own counter at zero.
