# inject

When you close a page, xmob releases the [models it created](/di.md#owned-models) along with their subscriptions and queries.

## Ways to call inject {#models}

| Call                                          | Result                                               |
| --------------------------------------------- | ---------------------------------------------------- |
| `inject(Cart)`                                | A new cart on every call                             |
| `inject(Product, { id })`                     | A separate product model even for the same ID        |
| `inject.singleton(Session)`                   | One session per application root                     |
| `inject.scoped(Cart)`                         | One cart in the current injector                     |
| `inject.factory(Product)`                     | A synchronous factory for new products               |
| `inject.lazy(() => import('./product-form'))` | An asynchronous factory for new forms                |
| `inject.get(token, options?)`                 | The nearest registered value                         |
| `inject.optional(token, options?)`            | The nearest value, or `null` if the token is missing |

## Load a fresh form on demand {#lazy}

Load the form code when someone first opens the dialog. Even if two dialogs open at once, they share one download and each starts with an empty draft.

<<< ../../examples/models/product-page.ts

Keep `return await` here. With `return form.open()`, the function would exit the `using` block and release the form while the dialog was still open.

If the download fails, the next call tries again. If the page closes during the download, pending calls reject with `AbortError` and the form never opens.

For a named export, use `inject.lazy(() => import('./product-form').then(m => m.ProductForm))`.

::: details Form and dialog implementation

<<< ../../examples/models/product-form.ts

<<< ../../examples/models/dialog.ts

:::

## Find a provider {#lookup}

A page can override the app’s language for a preview. Use `skipSelf` to check what language would apply without that override.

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

`inject.optional` also accepts `self` and `skipSelf`. It preserves a registered `undefined`. Only a missing provider gives `null` instead of [xmob 11](/errors/11.md). Provider errors, a missing injection context ([xmob 8](/errors/8.md)) and circular dependencies ([xmob 10](/errors/10.md)) still throw.

## InjectionToken and Injectable

- `new InjectionToken<T>(description, { factory })` gives a typed token a default value that the root creates on first use. Omit `factory` and the options object to require a provider. The description is a label. Two tokens can share it and still be distinct.
- `InjectionToken.shared<T>(id)` gives [independent bundles a common symbol](/modules.md#independent-bundles) for the same ID.
- `@Injectable({ providedIn: 'root' })` creates one instance per root on first use. A closer provider can override it.

## When inject is available {#injection-context}

Import `inject` from `@xmob/core` or `@xmob/core/di`.

The [current injector](create-injector.md) is available only during a synchronous call. Capture `inject.factory` or `inject.lazy` in a field or constructor to create models in a click handler or after `await`. TypeScript infers both the arguments and the result from the class. For a later lookup, save the injector and call `injector.get(token)` while it is alive.

In a [nested JSX view](/models.md#inject-a-parent-model), look up dependencies during render. In plain TypeScript, `injector.run(fn)` and `runInInjectionContext(injector, fn)` restore the previous context when `fn` returns. `getCurrentInjector()` returns `undefined` outside a context.

## Class requirements {#class-requirements}

- `inject(Class, ...args)` works without a base class. Keep instances extensible so xmob can add a non-enumerable `Symbol.dispose`. Each instance has its own [providers and subscriptions](/di.md#owned-models).
- `scoped` and `singleton` require a class with no required arguments. A provider registered in the selected injector takes precedence. For [SSR](/ssr.md#per-request-state), use a separate root per request.
