# createInjector

`createInjector(providers?, parent?)` returns an `Injector`. Omit `parent` to create an independent root. An injector creates each service on first use and keeps it until you destroy the injector.

The tab below asks for `Session` first, but the root registered it. Closing the tab leaves the session alive. Closing the root ends the session.

```ts
import { createInjector, Injector, inject } from '@xmob/core';

class Session {
  lifetime = inject.get(Injector);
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

## How to register a service {#providers}

Pass a `readonly Provider[]`. The injector where you register a provider owns the instance it creates. A child can register its own provider for the same `Token<T>`.

| Registration                                         | Result                                                                                        |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `Service` or `{ provide: Token, useClass: Service }` | Calls the constructor of `Type<T>` with no arguments in the injector where you registered it. |
| `{ provide: Token, useFactory: fn }`                 | Calls `fn()` in that injector and caches the result.                                          |
| `{ provide: Token, useValue: value }`                | Returns `value` as supplied. You handle cleanup.                                              |
| `{ provide: Token, useExisting: Other }`             | Gives `Token` the same instance as `Other`.                                                   |

Finish registration before the first lookup. Trying to replace a provider after that point throws [xmob 9](/errors/9.md).

## Injector methods

- `get(token, options?)` looks up a service. It accepts the same [options as `inject.get`](inject.md#parameters-and-return-value).
- `run(fn)` makes this injector current while `fn` runs synchronously and returns the result of `fn`.
- `provide(providers)` adds providers here. `createChild(providers?)` creates a child injector with its own registrations.
- `destroy()` closes the injector once. A later lookup throws [xmob 7](/errors/7.md). `Symbol.dispose` also calls `destroy()`.

## signal · onDestroy {#lifetime}

Call `inject.get(Injector)` to find out when a service should stop work. At the start of shutdown, `signal` (an `AbortSignal`) fires and `destroyed` becomes `true`.

Register a cleanup function with `onDestroy(fn)`. It returns a function you can call to unregister `fn`. If shutdown has already started, `onDestroy` runs `fn` immediately.

The injector closes its children first, then runs cleanup callbacks in reverse order. A service created by a class or factory can implement `[Symbol.dispose]()` or `ngOnDestroy()`. The injector also stops its [subscriptions](autorun.md) unless you chose manual cleanup.
