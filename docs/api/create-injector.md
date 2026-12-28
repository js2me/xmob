# createInjector

`createInjector(providers?, parent?)` returns an `Injector`. Without a parent it creates an independent root. Each injector creates its services lazily and caches them until destruction.

```ts
import { createInjector, DestroyRef, inject } from '@xmob/core';

class Session {
  lifetime = inject(DestroyRef);
}

const root = createInjector([Session]);
const tab = root.createChild();
const session = tab.get(Session);
console.log(session === root.get(Session)); // true

tab.destroy();
console.log(session.lifetime.destroyed); // false
root.destroy();
console.log(session.lifetime.destroyed); // true
```

## Providers

Pass a `readonly Provider[]`. The injector that declares a provider owns its instance, even when a child resolves it first. A child can override the same `Token<T>` locally.

| Registration                                         | Result                                                          |
| ---------------------------------------------------- | --------------------------------------------------------------- |
| `Service` or `{ provide: Token, useClass: Service }` | Construct a `Type<T>` with no arguments in the declaring scope. |
| `{ provide: Token, useFactory: fn }`                 | Run `fn()` in the declaring scope and cache its result.         |
| `{ provide: Token, useValue: value }`                | Return the supplied value. The caller owns cleanup.             |
| `{ provide: Token, useExisting: Other }`             | Resolve the other token and reuse its instance.                 |

Register providers before resolving their tokens. Replacing a resolved entry throws [xmob 9](/errors/9.md).

## Injector methods

- `get(token, options?)` looks up a dependency using the same [options as `inject`](inject.md#parameters-and-return-value).
- `run(fn)` makes this injector current for a synchronous call and returns its result.
- `provide(providers)` registers a list of providers. `createChild(providers?)` returns a new child scope.
- `destroy()` closes the scope once. Later lookups throw [xmob 7](/errors/7.md). `Symbol.dispose` calls `destroy()`.

## DestroyRef

Use `inject(DestroyRef)` to access the current lifetime. `signal` is an `AbortSignal` that aborts at the start of shutdown. `destroyed` indicates whether shutdown has begun. `onDestroy(fn)` registers a callback and returns a function to unregister it. Registration on an already closed lifetime runs the callback immediately.

Children close before parent cleanup. Callbacks run in reverse order. Class and factory providers can implement `[Symbol.dispose]()` or `ngOnDestroy()`. Scoped [subscriptions](autorun.md) stop automatically unless they opt into manual cleanup.
