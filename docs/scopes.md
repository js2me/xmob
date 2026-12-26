# Signals and service lifetimes

Signals, dependency injection and the module host use optional entry points. You can use signals without creating an injector. The injector itself has no UI dependency.

## Signals

```ts
import { batch, computed, effect, signal } from '@xmob/core/signals';

const files = signal(5);
const reviewed = signal(0);
const remaining = computed(() => files() - reviewed());
const log = effect(() => console.log(remaining()));

batch(() => {
  files.set(8);
  reviewed.update((n) => n + 1);
});
log.destroy();
```

Signals and observable stores share tracking, including batched updates. A signal compares writes with `Object.is` by default. Pass `{ equal }` for custom equality. `asReadonly()` exposes only the read function. To change an array stored in a signal, assign a new array or use an observable collection.

Computed signals are lazy. Tracked reads use the observable dependency graph. Standalone reads reuse a value between writes without leaving a subscription behind. Effects run synchronously when the outer batch ends. Register cleanup synchronously with `onCleanup` to release resources before the next execution and on destruction.

## Dependency injection

Create one root per application or server request. Providers are lazy singletons owned by their declaring injector. A child can override a provider without changing the parent's instance.

```ts
import { createInjector, inject, Injectable, InjectionToken, DestroyRef } from '@xmob/core/di';

const Workspace = new InjectionToken<string>('workspace');

@Injectable({ providedIn: 'root' })
class Session {
  id = crypto.randomUUID();
}

class Tab {
  workspace = inject(Workspace);
  session = inject(Session);
  lifetime = inject(DestroyRef);
}

const root = createInjector();
const tab = root.createChild([Tab, { provide: Workspace, useValue: 'project-a' }]);
const model = tab.get(Tab);

console.log(model.workspace, model.session === root.get(Session));
tab.destroy();
console.log(model.lifetime.signal.aborted);
root.destroy();
```

| Registration                                                       | Lifetime                                                                  |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `Service` or `{ provide: Api, useClass: Service }`                 | Instantiate once on first resolution, dispose with the declaring injector |
| `{ provide: Api, useFactory: () => new Service() }`                | Synchronous factory in the declaring injector, same ownership             |
| `{ provide: Name, useValue: 'docs' }`                              | Caller retains ownership                                                  |
| `{ provide: Alias, useExisting: Api }`                             | Resolve the existing provider without duplicate disposal                  |
| `new InjectionToken('id', { factory: () => crypto.randomUUID() })` | Default provider at the root unless overridden                            |

Use constructor field initializers or call `scope.run(() => inject(Token))`. The current context exists only on the synchronous call stack. Capture dependencies before `await`. If you need late lookup, keep the injector, check its signal and use `scope.get(Token)`. `optional: true` returns `null` for a missing provider. `self` restricts lookup to the starting scope and `skipSelf` starts with the parent. Cycles and access to destroyed scopes throw.

Register additional providers with `scope.provide([...])` before resolving their tokens. The last declaration wins for an unresolved token. Resolving a service in a parent cannot see providers declared only in its children.

`DestroyRef.signal` aborts at the start of shutdown. Children close before the parent's cleanup callbacks. Callbacks run in reverse registration order. Services created by the injector can implement `[Symbol.dispose]()` or `ngOnDestroy()`. An exception in one callback does not prevent other callbacks from running. Cleanup is synchronous and repeated destruction is safe.

An `effect` created in an injection context joins that lifetime by default. Pass `{ injector }` to set the owner explicitly or `{ manualCleanup: true }` to take responsibility for `destroy()`. A manually owned effect that outlives its injector loses the injection context.

## Views and models

Use `component` from `@xmob/core` with the Vite plugin. A mounted model gets its own injector. The view receives that model directly. Local providers are lazy. Descendants can inject the model by its class. The [React and Solid example](../examples/file-list.tsx) uses the same [models](../examples/review.ts).

To attach a view to a microfrontend, define its root component inside the module's `mount` function. Pass the connection's injector as its parent and return the UI unmount function to the host.

```tsx
import { component } from '@xmob/core';
import { inject } from '@xmob/core/di';
import type { ModuleContext } from '@xmob/core/modules';
import { Workspace, mountView } from './shell';

class Panel {
  workspace = inject(Workspace);
}

export function mount({ injector }: ModuleContext) {
  const Page = component(Panel, (panel) => <h1>{panel.workspace.name}</h1>, { injector });
  return mountView(() => <Page />);
}
```

Here `mountView` is application code that inserts the view and returns a function to unmount it. Destroying a model releases only its own scope. Disconnecting the module closes all its child scopes. The application's parent injector stays alive.

The [integration test](../tests/microfrontends.test.ts) builds a [React host](../tests/fixtures/host.tsx) and a [Solid remote](../tests/fixtures/remote.tsx) independently. Both can increment the same observable counter. After reconnecting, the remote retains the host's value and starts its own counter at zero.

### Server rendering and client work

React and Solid render the model, its props and injected services into HTML. Use the same initial data on the server and client. Give each request its own injector and destroy it when the response finishes or is aborted. Keep it alive through the last Suspense retry when streaming.

| When work should run                                           | Where to put it                                                                                |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| During rendering, including SSR                                | Initial values, computed getters and other deterministic calculations                          |
| Once when the view mounts                                      | Standalone `fetch`, `setTimeout` and `setInterval` statements in the constructor with `xmob()` |
| Once for a custom client, browser API or assigned timer handle | A model method named `onMount()` or `onMount(signal: AbortSignal)`                             |
| On mount and again when inputs change                          | A scoped `effect` that reads the inputs and registers cleanup                                  |

The [Vite transform](../packages/vite-plugin/README.md#constructor-calls) defers the full call, including arguments and promise chains. It leaves assigned results, class fields, callbacks and helper methods alone. Code outside a staged model or service constructor keeps its normal timing. When the scope closes, xmob cancels the timers and aborts pending fetches. It preserves an existing request signal using `AbortSignal.any`. Your own promise handlers still run, including `.catch()` and `.finally()`.

For custom startup, xmob calls the model's `onMount` once per mounted lifetime. The method can use `inject()` before the first `await`. The optional `OnMount` interface provides a type check. No decorator or base class is required.

```tsx
import { component, type OnMount } from '@xmob/core';
import { inject } from '@xmob/core/di';
import { ChatClient } from './chat-client';

class Inbox implements OnMount {
  onMount(signal: AbortSignal) {
    const connection = inject(ChatClient).connect({ signal });
    return () => connection.close();
  }
}

export const Chat = component(Inbox, () => <section>Inbox</section>, {
  providers: [ChatClient],
});
```

The signal aborts before cleanup. You can also return a cleanup function from an async method. If the model closes during the wait, xmob runs the late cleanup immediately. Check `signal.aborted` before applying late results. Handle network errors in the request chain or async method. xmob ignores cancellation errors from the supplied signal when the returned promise rejects.

Changing props keeps the same model and does not restart `onMount`. In this example, the server renders the initial count. The browser opens a connection after mount and replaces it when the room changes.

```tsx
import { component, makeAutoObservable } from '@xmob/core';
import { effect } from '@xmob/core/signals';

class Presence {
  online: number;

  constructor(readonly props: { room: string; initial: number }) {
    this.online = props.initial;
    makeAutoObservable(this);
    effect((cleanup) => {
      const stream = new EventSource('/rooms/' + encodeURIComponent(props.room));
      stream.onmessage = (event) => {
        this.online = Number(event.data);
      };
      cleanup(() => stream.close());
    });
  }
}

export const Badge = component(Presence, (room) => <output>{room.online}</output>);
```

Both adapters defer `effect`, `autorun`, `reaction` and `when` declared during model and service construction. A discarded render starts none of them. A service shared by multiple views starts once and lives until its declaring injector closes. A real remount, including a hot reload, can create a new model.

For a legacy React constructor that requires the DOM immediately, `{ fallback: <span>Loading…</span> }` as the third argument of `component` opts into client-only construction.

## Microfrontends

Use [the working example](../examples/modules) with `pnpm dev:modules`. The host owns a root and a loader. A loader can use dynamic import, a federation runtime or an existing application registry.

```ts
// host.ts
import { createInjector, InjectionToken } from '@xmob/core/di';
import { createModuleHost } from '@xmob/core/modules';

const Workspace = InjectionToken.shared<string>('example/v1/workspace');
const root = createInjector([{ provide: Workspace, useValue: 'project-a' }]);
const host = createModuleHost(root);

const connection = host.connect('review', () => import('./review.js'));
if (await connection.ready) {
  console.log('Review is active');
}

// On navigation away
connection.disconnect();
// On application shutdown
root.destroy();
```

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

- `connect(id, load, providers?)` returns a handle immediately. Repeated calls with the same ID share the in-flight or active connection. Disconnect first to load a new version.
- Each connection owns one child injector. The optional third argument installs host bindings first. The loaded module can export `providers`. Access a module's public services with `connection.injector.get(Token)` after readiness.
- The loader receives an `AbortSignal`. Disconnecting during import resolves `ready` to `false` and prevents mounting. A successful mount resolves it to `true`. Failed startup rejects it, rolls back registered resources and frees the ID for retry.
- `mount` can return a cleanup function, directly or through a promise. Register each acquired resource with `onDestroy` as soon as possible. If a late mount returns a cleanup after disconnect, the host runs it immediately. Check `signal.aborted` after asynchronous work before changing the UI. A dynamic import itself can finish after cancellation.
- `host.disconnect(id)`, `connection.disconnect()` and parent shutdown release owned resources. Destroying a host leaves its external parent alive. Use a separate host per independently managed application.

Prefer one shared copy of the framework, adapter and core. Compatible xmob bundles in the same JavaScript realm share tracking and the synchronous injection context through versioned symbols. They keep separate roots. Share contract types and use versioned `InjectionToken.shared` identifiers when each bundle has its own class constructors. A new `InjectionToken('name')` uses object identity. Separate windows, workers and unrelated runtime versions need an explicit message or snapshot boundary.

The host provides lifetime management. URL selection, retries, caching, resource fetching and routing remain application choices.
