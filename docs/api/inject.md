# inject

## Create a model or share a service {#models}

| Call                                          | Result                                               |
| --------------------------------------------- | ---------------------------------------------------- |
| `inject(Cart)`                                | A new cart on every call                             |
| `inject(Product, { id })`                     | A new product with the given constructor arguments   |
| `inject.singleton(Session)`                   | One session per application root                     |
| `inject.scoped(Cart)`                         | One cart in the current injector                     |
| `inject.factory(Product)`                     | A synchronous factory for new products               |
| `inject.lazy(() => import('./product-form'))` | An asynchronous factory for new forms                |
| `inject.get(token, options?)`                 | The nearest registered value                         |
| `inject.optional(token, options?)`            | The nearest value, or `null` if the token is missing |

`inject(Class, ...args)` returns the instance itself. Each instance has a child injector with its own `static providers`, subscriptions and queries. Closing the parent closes every live child. Use `using` to close a model early. xmob adds a non-enumerable `Symbol.dispose` to the instance, so it must be extensible. No base class is required.

`scoped` and `singleton` use an existing binding in the selected injector or register a class with no required arguments there. A child calling `inject.get(Cart)` shares its page’s cart. Calling `inject.scoped(Cart)` in a child model gives that model its own cart. Create a separate root for each SSR request.

## Load a fresh form on demand {#lazy}

Capture a factory in a field or constructor. Both `factory` and `lazy` remember that injector, so calls work in event handlers and after `await`. TypeScript infers the parameters and the instance type from the constructor.

<<< ../../examples/models/product-page.ts

The first call loads the default export. For a named export use `inject.lazy(() => import('./product-form').then(m => m.ProductForm))`. Concurrent calls share the import. Each receives an independent, empty form. A failed import can be retried. If the owner closes during import, callers receive an `AbortError` and no model is created.

Keep `return await` inside the `using` block so the form stays alive until the dialog settles. The dialog provider receives the model and its abort signal.

<<< ../../examples/models/product-form.ts

<<< ../../examples/models/dialog.ts

## Find a provider {#lookup}

`inject.get(token, options?)` looks for the nearest provider, starting at the [current injector](create-injector.md). Import it from `@xmob/core` or `@xmob/core/di`.

`inject.optional` accepts `self` and `skipSelf`. It propagates provider errors and preserves a registered `undefined`.

The page below overrides the app’s language. `inject.get(Locale)` returns the page’s `fr`. With `skipSelf: true` it skips the page and gets `en` from the root.

```ts
import { createInjector, inject, InjectionToken } from '@xmob/core';

const Locale = new InjectionToken<string>('locale');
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

`optional: true` still requires an active injector. Without one you get [xmob 8](/errors/8.md). A missing required provider gives [xmob 11](/errors/11.md), and a cycle between providers gives [xmob 10](/errors/10.md).

## InjectionToken and Injectable

- `new InjectionToken<T>(description, { factory })` gives a typed token a default value that the root creates on first use. Omit `factory` and the options object to require a provider. The description is a label. Two tokens can share it and still be distinct.
- `InjectionToken.shared<T>(id)` gives [independent bundles a common symbol](/modules.md#independent-bundles) for the same ID.
- `@Injectable({ providedIn: 'root' })` creates one instance per root on first use. A closer provider can override it.

## When inject is available {#injection-context}

`getCurrentInjector()` returns the active `Injector` or `undefined`. Use `runInInjectionContext(injector, fn)` or `injector.run(fn)` to run `fn` with that injector. Both calls return the result of `fn` and restore the previous injector when the synchronous call ends.

Use `inject.get` in a [nested JSX view](/models.md#inject-a-parent-model). Create fresh instances in the model or call a captured factory in an event handler. For a later lookup, keep the injector and call `injector.get(token)` while it is active.
