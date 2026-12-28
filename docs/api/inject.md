# inject

`inject(token, options?)` looks for the nearest provider, starting at the [current injector](create-injector.md). Import it from `@xmob/core` or `@xmob/core/di`.

The page below overrides the app’s language. `inject(Locale)` returns the page’s `fr`. With `skipSelf: true` it skips the page and gets `en` from the root.

```ts
import { createInjector, inject, InjectionToken } from '@xmob/core';

const Locale = new InjectionToken<string>('locale');
const root = createInjector([{ provide: Locale, useValue: 'en' }]);
const page = root.createChild([{ provide: Locale, useValue: 'fr' }]);

page.run(() => {
  console.log(inject(Locale)); // fr
  console.log(inject(Locale, { skipSelf: true })); // en
});
root.destroy();
```

## Where the lookup starts and stops {#parameters-and-return-value}

A `Token<T>` can be a class, typed token or shared symbol. By default `inject` returns `T` and all three flags in `InjectOptions` are `false`.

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

Call `inject` in a model or service field initializer, in its constructor or in a [nested JSX component](/models.md#inject-a-parent-model). Get the service before `await`. For a later lookup, call `injector.get(token)` while the injector is still active.
