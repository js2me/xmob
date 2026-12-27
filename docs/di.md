# Dependency injection

Import stores and DI from `@xmob/core`. Named store imports let bundlers omit unused DI code. Existing imports from `@xmob/core/di` share the same tokens, classes and injection context.

Create one root per application or server request. Providers are lazy singletons owned by their declaring injector. A child can override a provider without changing the parent's instance.

```ts
import { createInjector, inject, Injectable, InjectionToken, DestroyRef } from '@xmob/core';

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

## Register providers

For a service shared within one root, use `@Injectable({ providedIn: 'root' })`. For a service owned by a [component model](models.md#choose-a-factory-lifetime), put `static providers = [Service]` on the model. Each mount registers the list before field initializers and the constructor run. A local registration shadows a parent provider or root default.

The model's list accepts the same providers as `createInjector()`. An explicit `providers` option on `component()` or `createModel()` adds entries after the static list, so a test can replace a single service and keep the others.

| Registration                                                       | Lifetime                                                                  |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `Service` or `{ provide: Api, useClass: Service }`                 | Instantiate once on first resolution, dispose with the declaring injector |
| `{ provide: Api, useFactory: () => new Service() }`                | Synchronous factory in the declaring injector, same ownership             |
| `{ provide: Name, useValue: 'docs' }`                              | Caller retains ownership                                                  |
| `{ provide: Alias, useExisting: Api }`                             | Resolve the existing provider without duplicate disposal                  |
| `new InjectionToken('id', { factory: () => crypto.randomUUID() })` | Default provider at the root unless overridden                            |

## Resolve dependencies

In a [nested JSX function](models.md#inject-a-parent-model), call `inject(Token)` directly in the component body. The Vite plugin reads the nearest model's injector for that view. Use the returned object in event handlers and asynchronous callbacks.

In ordinary TypeScript, use constructor field initializers during model or service construction, or call `scope.run(() => inject(Token))`. The current context exists only on the synchronous call stack. Capture dependencies before `await`. If you need late lookup, keep the injector, check its signal and use `scope.get(Token)`. `optional: true` returns `null` for a missing provider. `self` restricts lookup to the starting scope and `skipSelf` starts with the parent. See [missing injection context](errors/8.md), [missing provider](errors/11.md) and [circular dependency](errors/10.md) for lookup failures.

Register additional providers with `scope.provide([...])` before resolving their tokens. A later replacement throws [`Already resolved` (xmob 9)](errors/9.md). The last declaration wins for an unresolved token. Resolving a service in a parent cannot see providers declared only in its children.

### Register a service from constructor inputs

If a service needs an initial prop, register it in the model constructor before calling `inject`. Here the client keeps its original URL for this mount.

```ts
import { inject, Injector } from '@xmob/core';

class Client {
  constructor(readonly url: string) {}
}

class Panel {
  readonly client: Client;

  constructor(readonly props: { url: string }) {
    inject(Injector).provide([
      { provide: Client, useFactory: () => new Client(this.props.url) },
    ]);
    this.client = inject(Client);
  }
}
```

For a value that follows changing props, [inject a factory and use a computed getter](models.md#choose-a-factory-lifetime).

## Release services

`DestroyRef.signal` aborts at the start of shutdown. Late lookups throw [`Already destroyed` (xmob 7)](errors/7.md). Children close before the parent's cleanup callbacks. Callbacks run in reverse registration order. Services created by the injector can implement `[Symbol.dispose]()` or `ngOnDestroy()`. An exception in one callback does not prevent other callbacks from running. Cleanup is synchronous and repeated destruction is safe.

[`autorun`, `reaction` and `when`](reactions.md) use the current injector as their owner. Their synchronous callbacks can call `inject()` on every run. Use `injector.run(() => autorun(...))` to choose an owner explicitly. With `{ manualCleanup: true }`, call the returned disposer yourself. Capture dependencies up front if a subscription can outlive its injector.

## Override a service in a test

Use a typed token when a consumer depends on a contract. Supply a different value in a child injector. The parent keeps its original service.

```ts
import { createInjector, inject, InjectionToken } from '@xmob/core';

const Clock = new InjectionToken<() => number>('clock');
const root = createInjector([{ provide: Clock, useValue: Date.now }]);
const test = root.createChild([{ provide: Clock, useValue: () => 42 }]);

const timestamp = test.run(() => inject(Clock)());
console.log(timestamp); // 42
test.destroy();
root.destroy();
```

Two calls to `new InjectionToken('clock')` produce distinct keys. Use [a shared token](modules.md#independent-bundles) when separately built modules cannot import the same instance.
