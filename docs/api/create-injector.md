# createInjector

`createInjector(providers?, parent?)` returns a new `Injector`. Pass `parent` to share the parent’s services. Omit it to create an independent root.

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

`tab.get(Session)` and `root.get(Session)` return the same instance. It belongs to `root` and remains available after `tab.destroy()`.

## How to register a service {#providers}

Pass a `readonly Provider[]`. The injector creates each service on first use and keeps it until it closes. A child can register its own provider for the same `Token<T>`.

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
- `destroy()` closes the injector. Calling it again is safe. After shutdown, `get` throws [xmob 7](/errors/7.md). The `[Symbol.dispose]()` method also calls `destroy()`.

## Service cleanup {#lifetime}

To cancel a request when the injector closes, pass `inject.get(Injector).signal` (an `AbortSignal`) to `fetch`. When the signal aborts, `destroyed` becomes `true`.

Register a cleanup function with `onDestroy(fn)`. It returns a function you can call to unregister `fn`. If shutdown has already started, `onDestroy` runs `fn` immediately.

After aborting the signal, the injector closes its children and runs its own cleanup callbacks in reverse order. If any callback throws, the injector runs the rest and reports the errors together in an `AggregateError`.

For synchronous cleanup in a service created through a class or factory, implement `[Symbol.dispose]()` or `ngOnDestroy()`. The injector also [stops its subscriptions](/di.md#release-services) unless you opt out.
