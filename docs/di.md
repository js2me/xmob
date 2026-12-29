# Dependency injection

Two tabs can show different projects while sharing the same signed-in session. With dependency injection (DI), each tab asks for a project name and a session. An **injector** looks them up. A **provider** tells the injector what to return or how to create it.

Give the app a root injector and each tab a child injector. On the server, start a new root for every request. In this example, the tab gets `project-a` from its own injector and `Session` from the root.

```ts
import { createInjector, inject, InjectionToken, Injector } from '@xmob/core';

const Workspace = new InjectionToken<string>('workspace');

class Session {
  id = crypto.randomUUID();
}

class Tab {
  workspace = inject.get(Workspace);
  session = inject.singleton(Session);
  lifetime = inject.get(Injector);
}

const root = createInjector();
const tab = root.createChild([Tab, { provide: Workspace, useValue: 'project-a' }]);
const model = tab.get(Tab);

console.log(model.workspace, model.session === root.get(Session));
tab.destroy();
console.log(model.lifetime.signal.aborted);
root.destroy();
```

## Where to register a service {#register-providers}

The first log prints `project-a true`. `inject.singleton(Session)` registers the session at the application root. Closing the tab aborts `model.lifetime.signal` and leaves the root session available.

To give each [component model](models.md#choose-a-factory-lifetime) a private service, declare `static providers = [Service]`. xmob registers these providers before the model’s fields and constructor run. The local registration takes priority over a parent’s.

`static providers` accepts the same entries as `createInjector()`. The `providers` option of `component()` and `createModel()` adds entries after the static ones. In a test you can replace just one service this way.

| Registration                                                       | Who creates and releases the value?                                                     |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `Service` or `{ provide: Api, useClass: Service }`                 | The registering injector creates one instance on first use and releases it on shutdown. |
| `{ provide: Api, useFactory: () => new Service() }`                | The same injector calls the factory synchronously once and manages its result.          |
| `{ provide: Name, useValue: 'docs' }`                              | You supply a value and remain responsible for it.                                       |
| `{ provide: Alias, useExisting: Api }`                             | Both tokens point to the same provider. Cleanup runs once.                              |
| `new InjectionToken('id', { factory: () => crypto.randomUUID() })` | The root supplies the default unless a closer provider overrides it.                    |

## A separate model for each call {#owned-models}

Use `inject(Product, { id })` for a new instance now. Store `inject.factory(Product)` if you want to create instances later. The factory keeps the page’s injector across `await`. Each product gets its own subscriptions and can read the same page cart.

```ts
import { inject } from '@xmob/core';

class Cart {
  items: number[] = [];
}

class Product {
  cart = inject.get(Cart);
  constructor(readonly props: { id: number }) {}
}

class ProductPage {
  cart = inject.scoped(Cart);
  first = inject(Product, { id: 1 });
  createProduct = inject.factory(Product);

  select(id: number) {
    return this.createProduct({ id });
  }
}
```

When the page closes, xmob releases its products, their queries and subscriptions. For a shorter lifetime use `using product = this.createProduct({ id })`. To load the class on first use, see [the lazy form example](api/inject.md#lazy).

## How inject finds a dependency {#resolve-dependencies}

In a [nested JSX component](models.md#inject-a-parent-model), call `inject.get(Token)` in the function body. The Vite plugin starts the lookup at the nearest model. Use the object you got back in event handlers and async callbacks.

In plain TypeScript, call `inject` as a model or service initializes its fields, or use `scope.run(() => inject.get(Token))`. Get the dependency before `await`. The [current injector](errors/8.md) is only available during the synchronous call. For a later lookup, keep `scope`, check its signal and call `scope.get(Token)`.

By default the search starts here and goes up the parent chain. `self` checks just this injector. `skipSelf` starts at its parent. With `optional: true` you get `null` if there’s [no provider](errors/11.md). A [circular dependency](errors/10.md) still throws.

Register extra providers with `scope.provide([...])` before the first lookup. The last entry for a token wins until you request it. Trying to replace it afterwards raises [xmob 9](errors/9.md). A parent creates its services using its own providers and its ancestors’ providers. It cannot see a child’s registrations.

Import DI and store functions by name from `@xmob/core` so bundlers can drop unused exports. `@xmob/core/di` gives you the same classes, tokens and current injector.

### Use a prop to create a service {#register-a-service-from-constructor-inputs}

This panel needs a client for its initial URL. Register a factory in the constructor, then call `inject.get(Client)`. The client keeps that URL until the panel unmounts.

```ts
import { inject, Injector } from '@xmob/core';

class Client {
  constructor(readonly url: string) {}
}

class Panel {
  readonly client: Client;

  constructor(readonly props: { url: string }) {
    inject
      .get(Injector)
      .provide([{ provide: Client, useFactory: () => new Client(this.props.url) }]);
    this.client = inject.get(Client);
  }
}
```

If a new URL should give you a new client, [inject the factory and call it from a computed getter](models.md#choose-a-factory-lifetime).

## What destroy does {#release-services}

Calling `destroy()` aborts `Injector.signal`. A lookup after that throws [xmob 7](errors/7.md). Child injectors shut down before the parent’s cleanup callbacks run. Callbacks run in reverse order, even if one throws. An injector-created service can implement `[Symbol.dispose]()` or `ngOnDestroy()`. Cleanup is synchronous and you can safely call `destroy()` again.

The current injector also stops [`autorun`, `reaction` and `when`](reactions.md). Their callbacks can call `inject.get(token)` synchronously on each run. To pick the injector, use `injector.run(() => autorun(...))`. With `{ manualCleanup: true }` you call the stop function yourself. If the subscription can outlive the injector, get the dependencies at startup.

## Replace the clock in a test {#override-a-service-in-a-test}

The code under test needs a function that returns a number. Give that function a typed token, `Clock`. The child injector can return a constant while the rest of the app continues to use `Date.now`.

```ts
import { createInjector, inject, InjectionToken } from '@xmob/core';

const Clock = new InjectionToken<() => number>('clock');
const root = createInjector([{ provide: Clock, useValue: Date.now }]);
const test = root.createChild([{ provide: Clock, useValue: () => 42 }]);

const timestamp = test.run(() => inject.get(Clock)());
console.log(timestamp); // 42
test.destroy();
root.destroy();
```

Two calls to `new InjectionToken('clock')` create different keys, even with identical names. Import the same token everywhere, or use a [shared token](modules.md#independent-bundles) across independent bundles.
