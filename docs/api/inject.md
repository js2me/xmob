# inject

`inject(token, options?)` resolves the closest matching provider in the current synchronous [injection scope](create-injector.md). Import the injection APIs from `@xmob/core` or `@xmob/core/di`.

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

## Parameters and return value

`token: Token<T>` identifies a service by class, typed token or shared symbol. The default result is `T`. The following `InjectOptions` all default to `false`.

| Option     | Effect                                                                       |
| ---------- | ---------------------------------------------------------------------------- |
| `optional` | Return `null` when no provider matches. The result type becomes `T \| null`. |
| `self`     | Restrict lookup to the starting injector.                                    |
| `skipSelf` | Start at the parent. Combined with `self`, search only that parent.          |

Even with `optional: true`, calling `inject` outside a context throws [xmob 8](/errors/8.md). A required missing provider throws [xmob 11](/errors/11.md). Circular dependencies throw [xmob 10](/errors/10.md).

## InjectionToken and Injectable

- `new InjectionToken<T>(description, { factory })` creates a typed key with a lazy root default. Omit the options to require a provider. Two tokens with the same description are distinct.
- `InjectionToken.shared<T>(id)` uses a [shared symbol across bundles](/modules.md#independent-bundles).
- `@Injectable({ providedIn: 'root' })` gives a class one lazy instance per root unless a nearer provider overrides it.

## Injection context

`getCurrentInjector()` returns the active `Injector` or `undefined`. `runInInjectionContext(injector, fn)` is equivalent to `injector.run(fn)`. Both return the callback's result and restore the previous scope when the synchronous call ends.

Call `inject` in a service or model initializer, a constructor or a [nested JSX view](/models.md#inject-a-parent-model). Capture dependencies before `await`. For later lookup use `injector.get(token)` while the injector is alive.
