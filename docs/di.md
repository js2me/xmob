# Dependency injection

How can an **Add to cart** button use the catalog’s cart without passing it through props? Create the cart in the catalog model with [`inject.scoped(Cart)`](api/inject.md#model). The nested `AddToCart` component gets that same instance with [`inject.get(Cart)`](models.md#inject-a-parent-model).

```tsx
import { component, inject, observable } from '@xmob/core';

class Cart {
  count = observable.box(0);
}

class CatalogModel {
  cart = inject.scoped(Cart);
}

function AddToCart() {
  const cart = inject.get(Cart);
  return <button onClick={() => cart.count.set(cart.count.get() + 1)}>Add to cart</button>;
}

export const Catalog = component(CatalogModel, (model) => (
  <section>
    <AddToCart />
    <output>In cart: {model.cart.count.get()}</output>
  </section>
));
```

Render two copies of `<Catalog />` on the page. Click the button twice in the first catalog. Its counter shows **In cart: 2** and the second still shows **In cart: 0**. Each catalog has its own cart.

## How long does a service live? {#release-services}

The cart lives as long as the catalog. With [`component`](api/component.md), xmob creates the model’s injector on mount and closes it on unmount. You don’t need to call `destroy()` yourself.

- Remove just the `AddToCart` button and the counter still shows two items.
- Unmount the whole `Catalog` and xmob releases its model and cart. The next mount starts at zero.
- To keep the cart across pages, [register it on a shared parent](scopes.md#project-state) that stays mounted.

By default, xmob stops [`autorun`, `reaction` and `when`](reactions.md) subscriptions created in the model. If you start a timer in [`onMount`](api/component.md#lifetime), return a function that stops it. xmob calls that function on unmount.

## Where to register a service {#register-providers}

An **injector** looks up a service by a key called a **token**. In the catalog example, the `Cart` class is the token. A **provider** specifies how to create the service or which existing value to return.

- If the parent and its descendants need the service, call `inject.scoped(Service)` in the parent model. That’s how `CatalogModel` gets its cart.
- If only descendants need the service, call [`inject.provide(Service, ...args)`](api/inject.md#model) in the parent constructor. The injector creates the service when a descendant first requests it.
- To reuse an application injector or replace a service in a test, pass [`injector` or `providers`](models.md#component-options) to `component` or `createModel`. xmob registers the providers before initializing model fields.

| Registration                                                 | Who creates and releases the value?                                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `Service` or `{ provide: Api, useClass: Service }`           | The injector creates one instance on first use and releases it on shutdown.                       |
| `{ provide: Api, useFactory: () => new Service() }`          | The injector calls the factory synchronously once, caches the result and releases it on shutdown. |
| `{ provide: Name, useValue: 'docs' }`                        | You supply a value and handle its cleanup.                                                        |
| `{ provide: Alias, useExisting: Api }`                       | Both tokens return the same service. The injector releases it once.                               |
| `inject.token('id', { factory: () => crypto.randomUUID() })` | The root calls the factory on first use. A child can override the value.                          |

## A separate model for each call {#owned-models}

Each call to `inject(Product, { id })` creates a new product model, even for the same `id`. To share a cart across products, call `inject.scoped(Cart)` in `ProductPage`.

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

The factory captures the injector of `ProductPage`, so it works after `await`. Each `Product` has its own child injector. Destroying the parent releases its models, queries and subscriptions. Use [`using`](api/inject.md#lazy) to release a model earlier.

## How inject finds a dependency {#resolve-dependencies}

In a [nested JSX component](models.md#inject-a-parent-model), call `inject.get(Token)` in the function body. The Vite plugin starts the lookup at the nearest model’s injector. Use the returned object in event handlers and async callbacks.

In plain TypeScript, call `inject.get(Token)` when initializing model or service fields. To choose the injector explicitly, use `scope.run(() => inject.get(Token))`.

The [current injector](errors/8.md) is available only during the synchronous call. Get the dependency before `await` or save `scope`. After `await`, check `scope.signal.aborted` and call `scope.get(Token)` if the injector is still active.

By default, xmob searches from the current injector up to the root. It never searches descendants.

- `{ self: true }` checks only the current injector.
- `{ skipSelf: true }` starts at the parent.
- `{ optional: true }` returns `null` if there’s [no provider](errors/11.md). A [circular dependency](errors/10.md) still throws.

Register extra providers with `scope.provide([...])`. The last provider for a token wins until the first lookup. Trying to replace it afterwards raises [xmob 9](errors/9.md).

Import functions by name from `@xmob/core` so bundlers can drop unused exports. `@xmob/core/di` gives you the same classes, tokens and current injector.

### Use a prop to create a service {#register-a-service-from-constructor-inputs}

Pass constructor arguments directly to `inject.scoped`. Here `Panel` creates a client with the URL from `props.url`.

```ts
import { inject } from '@xmob/core';

class Client {
  constructor(readonly url: string) {}
}

class Panel {
  readonly client: Client;

  constructor(readonly props: { url: string }) {
    this.client = inject.scoped(Client, this.props.url);
  }
}
```

Changing `props.url` keeps the same `Client`. If a new URL should give you a new client, [get the factory with `inject.get` and call it from a computed getter](models.md#choose-a-factory-lifetime).

## Override a provider in a test {#override-a-service-in-a-test}

To get a fixed time in a test, override `Clock` in a child injector. There’s no component here, so the test creates its own root with [`createInjector()`](api/create-injector.md).

```ts
import { createInjector, inject } from '@xmob/core';

const Clock = inject.token<() => number>('clock');
const root = createInjector([{ provide: Clock, useValue: Date.now }]);
const test = root.createChild([{ provide: Clock, useValue: () => 42 }]);

const timestamp = test.run(() => inject.get(Clock)());
console.log(timestamp); // 42
root.destroy();
```

At the end of the test, [`root.destroy()`](api/create-injector.md#injector-methods) closes both the root and its child `test`.

Two calls to `inject.token('clock')` create different keys. Import the same token everywhere, or use [`inject.token.shared` across independent bundles](modules.md#independent-bundles).
