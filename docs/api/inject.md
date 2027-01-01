# inject

Each call to `inject(Product, { id })` creates a [separate product model](/di.md#owned-models). To share a cart across products, register `Cart` on the page model and read it with `inject.get(Cart)`.

When the current injector closes, xmob releases models created with `inject`, stops their subscriptions and cancels their requests.

## Ways to call inject {#models}

| Call                                          | Result                                                    |
| --------------------------------------------- | --------------------------------------------------------- |
| `inject(Cart)`                                | A new `Cart` model instance on every call                 |
| `inject(Product, { id })`                     | A new `Product` instance even for the same `id`           |
| `inject.singleton(Session)`                   | One `Session` instance per root injector                  |
| `inject.scoped(Cart)`                         | One `Cart` instance per current injector                  |
| `inject.provide(Cart)`                        | Register a local provider without constructing it         |
| `inject.factory(Product)`                     | A synchronous factory for new `Product` instances         |
| `inject.lazy(() => import('./product-form'))` | An async factory for new `ProductForm` instances          |
| `inject.get(token, options?)`                 | The value from the nearest provider for `token`           |
| `inject.optional(token, options?)`            | The same value as `get`, or `null` if no provider matches |
| `inject.token<string>('API_URL')`             | A new key for a `string` value                            |
| `inject.token.shared<string>(id)`             | The same key for a given `id` across bundles              |

## Lazy loading a model {#lazy}

The `createForm` factory loads the module on first use. Two simultaneous calls share the import and create two `ProductForm` instances, each with its own `draft`.

<<< ../../examples/models/product-page.ts

The `using` declaration releases the form when `openForm` exits. With `return await form.open()`, it waits for the dialog to close. Without `await`, it would release the form as soon as it returned the promise.

If the import fails, the next call retries it. Destroying the injector during the import rejects pending calls with `AbortError` and prevents construction.

For a named export, use `inject.lazy(() => import('./product-form').then(m => m.ProductForm))`.

::: details `ProductForm` and `showDialog`

<<< ../../examples/models/product-form.ts

<<< ../../examples/models/dialog.ts

:::

## Register a local service {#model}

A model is an ordinary class. Use `inject.scoped` to register and resolve a service in the current injector.

```ts
import { inject } from '@xmob/core';

class Cart {}

class Page {
  cart = inject.scoped(Cart);
}
```

Each `Page` gets its own `Cart` when the field initializes. Children can access the same instance with `inject.get(Cart)`. A provider already registered in the current injector takes precedence over the default service.

When only descendants need a service, use `inject.provide(Class, ...args)` in the parent constructor instead of storing an unused instance.

```ts
import { inject } from '@xmob/core';

class TodoStore {
  constructor(readonly listId: number) {}
}

class TodoAppVM {
  constructor(props: { listId: number }) {
    inject.provide(TodoStore, props.listId);
  }
}

class TodoListVM {
  store = inject.get(TodoStore);
}
```

On the first call to `inject.get(TodoStore)`, the injector passes the original `props.listId` to the constructor. `inject.provide` returns `void` and preserves any existing local provider, including a test override. The injector releases the service when it closes.

Pass [`injector` and `providers`](/models.md#component-options) in the options of `component` or `createModel` when configuring the composition root. The optional local providers are registered before the model’s fields and constructor run.

Models created with `inject`, `inject.factory` or `inject.lazy` keep the calling or captured injector as their parent. Their own injector can register services with `inject.scoped`, or register other tokens through `inject.get(Injector).provide([...])` before the first lookup.

## Find a provider {#lookup}

Because `page` overrides `Locale`, `inject.get(Locale)` returns `'fr'`. With `skipSelf: true`, the search starts at the parent and returns `'en'`.

```ts
import { createInjector, inject } from '@xmob/core';

const Locale = inject.token<string>('locale');
const root = createInjector([{ provide: Locale, useValue: 'en' }]);
const page = root.createChild([{ provide: Locale, useValue: 'fr' }]);

page.run(() => {
  console.log(inject.get(Locale)); // fr
  console.log(inject.get(Locale, { skipSelf: true })); // en
});
root.destroy();
```

## Where the lookup starts and stops {#parameters-and-return-value}

A `Token<T>` can be a class, typed token or shared symbol. By default `inject.get` returns `T` and all three flags in `InjectOptions` are `false`.

| Option     | Effect                                                               |
| ---------- | -------------------------------------------------------------------- |
| `optional` | Returns `null` if no provider matches. The type becomes `T \| null`. |
| `self`     | Searches only the injector where the lookup starts.                  |
| `skipSelf` | Starts at the parent. With `self` also set, checks only that parent. |

`inject.optional` also accepts `self` and `skipSelf`. It preserves a registered `undefined`. Only a missing provider gives `null` instead of [xmob 11](/errors/11.md). Provider errors, a missing injection context ([xmob 8](/errors/8.md)) and circular dependencies ([xmob 10](/errors/10.md)) still throw.

## inject.token and Injectable {#injectiontoken-and-injectable}

Declare the key once at module scope. `inject.token` needs no active injector. Two calls with the same description create different keys.

```ts
import { component, inject } from '@xmob/core';

export const API_URL = inject.token<string>('API_URL');

class Client {
  url = inject.get(API_URL);
}

class Page {
  client = inject(Client);
}

export const View = component(Page, (page) => page.client.url, {
  providers: [{ provide: API_URL, useValue: '/api' }],
});
```

Here `Page` passes `'/api'` to the client. `inject.token('API_URL', { factory: () => '/api' })` supplies a default when no provider matches. TypeScript infers `string`. Each root injector calls the factory on first use and caches the result.

- `inject.token.shared<T>(id)` gives [independent bundles a common symbol](/modules.md#independent-bundles) for the same ID.
- `@Injectable({ providedIn: 'root' })` creates one instance per root on first use. A closer provider can override it.

## When inject is available {#injection-context}

Import `inject` from `@xmob/core` or `@xmob/core/di`.

The [current injector](create-injector.md) is available only during a synchronous call. Capture `inject.factory` or `inject.lazy` in a field or constructor to create models in a click handler or after `await`. TypeScript infers both the arguments and the result from the class. For a later lookup, save the injector and call `injector.get(token)` while it is alive.

In a [nested JSX view](/models.md#inject-a-parent-model), look up dependencies during render. In plain TypeScript, `injector.run(fn)` and `runInInjectionContext(injector, fn)` restore the previous context when `fn` returns. `getCurrentInjector()` returns `undefined` outside a context.

## Class requirements {#class-requirements}

- `inject(Class, ...args)` works without a base class. Keep instances extensible so xmob can add a non-enumerable `Symbol.dispose`. Each instance has its own [child injector and subscriptions](/di.md#owned-models).
- TypeScript checks the arguments of `inject.scoped(Class, ...args)` and `inject.provide(Class, ...args)` against the constructor. The injector uses them only on first registration. Repeated calls to `inject.scoped(Product, { id })` in one injector return the same instance even if `id` changes. Descendants can access it with `inject.get(Product)`.
- `inject.singleton(Class)` still requires a class with no required arguments. For [SSR](/ssr.md#per-request-state), use a separate root per request.
