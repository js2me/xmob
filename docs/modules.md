# Microfrontends

Try the [live example](examples.md#connect-a-microfrontend) or run `pnpm dev:modules`. The host owns a root and a loader. A loader can use dynamic import, a federation runtime or an existing application registry.

## Connect from the host

```ts
// host.ts
import { createInjector, InjectionToken } from '@xmob/core/di';
import { createModule } from '@xmob/core/modules';

const Workspace = InjectionToken.shared<string>('example/v1/workspace');
const root = createInjector([{ provide: Workspace, useValue: 'project-a' }]);
const { connect } = createModule(root);

const review = connect('review', () => import('./review.js'));
if (await review.ready) {
  console.log('Review is active');
}

// On navigation away
review.disconnect();
// On application shutdown
root.destroy();
```

## Mount the remote

A `ModuleLoader` returns a `Module` or a `Promise<Module>`. With a dynamic import, the file's `mount` function and optional `providers` export form the module.

```ts
// review.ts
import { inject, InjectionToken } from '@xmob/core/di';
import type { ModuleContext } from '@xmob/core/modules';

const Workspace = InjectionToken.shared<string>('example/v1/workspace');

class Review {
  name = inject(Workspace);
}

export const providers = [Review];

export function mount({ onDestroy }: ModuleContext) {
  const view = document.createElement('section');
  view.textContent = inject(Review).name;
  document.body.append(view);
  onDestroy(() => view.remove());
}
```

## Readiness and cancellation

- `connect(id, load, providers?)` returns a `ModuleConnection` immediately. Repeated calls with the same ID share the in-flight or active connection. Disconnect first to load a new version.
- Each connection owns one child injector. The optional third argument installs host bindings first. The loaded module can export `providers`. Access a module's public services with `connection.injector.get(Token)` after readiness.
- The loader receives an `AbortSignal`. Disconnecting during import resolves `ready` to `false` and prevents mounting. A successful mount resolves it to `true`. Failed startup rejects it, rolls back registered resources and frees the ID for retry.
- `mount` can return a cleanup function, directly or through a promise. Register each acquired resource with `onDestroy` as soon as possible. If a late mount returns a cleanup after disconnect, the host runs it immediately. Check `signal.aborted` after asynchronous work before changing the UI. A dynamic import itself can finish after cancellation.
- `disconnect(id)` or `connection.disconnect()` releases the resources for one connection. Call `destroy()` to close all connections and leave the parent injector alive. Destroying the parent also closes all connections.

## Independent bundles

Prefer one shared copy of the framework, adapter and core. Compatible xmob bundles in the same JavaScript realm share tracking and the synchronous injection context through versioned symbols. They keep separate roots. Share contract types and use versioned `InjectionToken.shared` identifiers when each bundle has its own class constructors. A new `InjectionToken('name')` uses object identity. Separate windows, workers and unrelated runtime versions need an explicit message or snapshot boundary.

The host provides lifetime management. URL selection, retries, caching, resource fetching and routing remain application choices.

The [integration test](../tests/microfrontends.test.ts) builds a [React host](../tests/fixtures/host.tsx) and a [Solid remote](../tests/fixtures/remote.tsx) independently. Both can increment the same observable counter. After reconnecting, the remote retains the host's value and starts its own counter at zero.

## Attach a component

Pass the module injector as the parent of the view. Create the root component in `mount` so that each connection captures its own injector. Here the host supplies a DOM node under the shared `Target` token.

```tsx
import { component } from '@xmob/core';
import { inject, InjectionToken } from '@xmob/core/di';
import type { ModuleContext } from '@xmob/core/modules';
import { createRoot } from 'react-dom/client';

const Target = InjectionToken.shared<HTMLElement>('review/v1/target');
const Workspace = InjectionToken.shared<string>('example/v1/workspace');

class Panel {
  workspace = inject(Workspace);
}

export function mount({ injector }: ModuleContext) {
  const Page = component(Panel, (panel) => <h1>{panel.workspace}</h1>, { injector });
  const root = createRoot(inject(Target));
  root.render(<Page />);
  return () => root.unmount();
}
```

Only the connection owns the child scope. The returned function unmounts the UI when that connection closes. Other modules keep their own scopes.
