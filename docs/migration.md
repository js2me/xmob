# Migrating an application

Start with a small screen and the app's own test suite. Keep existing models while comparing behavior. After that, replace one model lifetime at a time.

## MobX imports

Direct imports from `@xmob/core` are the simplest option. To validate an existing application such as [GitHome](https://github.com/js2me/githome) without editing its source imports, opt into aliases in Vite.

```ts
import { defineConfig } from 'vitest/config';
import solid from 'vite-plugin-solid';
import xmob from '@xmob/vite-plugin';

export default defineConfig({
  plugins: [xmob({ compat: ['mobx', 'mobx-solid'] }), solid()],
  test: {
    server: {
      deps: { inline: [/mobx/, /yummies/] },
    },
  },
});
```

The Vitest setting lets Vite apply the aliases inside bundled dependencies. Adapt the list to packages importing MobX in your project. For React use `compat: ['mobx', 'mobx-react-lite']` with the React plugin. Only exact package names match. Dependencies externalized by SSR or Node may bypass Vite. Check the final bundle for multiple reactive runtimes.

The `mobx` alias loads the store API and its MobX integration hooks from `@xmob/core/mobx`. This keeps dependency injection out of bundles even when a dependency reads `mobx[name]` dynamically. Import DI directly from `@xmob/core`. Named store imports from `@xmob/core` also let the bundler omit DI.

For TypeScript, switch direct imports or add the corresponding entries to `compilerOptions.paths` alongside your existing mappings.

```json
{
  "compilerOptions": {
    "paths": {
      "mobx": ["./node_modules/@xmob/vite-plugin/dist/mobx.d.ts"],
      "mobx-solid": ["./node_modules/@xmob/solid/dist/index.d.ts"]
    }
  }
}
```

## Replacing a view model

Use `component(Model, view, options?)` from `@xmob/core` in both React and Solid. Define the component at module scope. The model constructor receives live props. Put `inject` in the model's fields or constructor. The view only renders the supplied model.

```tsx
import { component, inject } from '@xmob/core';

class Images {
  avatar(id: string) {
    return '/api/avatar/' + encodeURIComponent(id);
  }
}

class Avatar {
  static providers = [Images];

  private images = inject(Images);

  constructor(readonly props: { id: string }) {}

  get url() {
    return this.images.avatar(this.props.id);
  }
}

export const Photo = component(Avatar, (avatar) => <img alt="Account" src={avatar.url} />);
```

Render `<Photo id={account.id} />`. A new ID updates the URL on the same model. If the service constructor needs values from props, [inject a factory](models.md#choose-a-factory-lifetime) and use a computed getter. The [account-switch test](../tests/solid-di.test.ts) uses `autorun` to cancel an old request and ignore late results.

| Existing responsibility             | xmob                                                                          |
| ----------------------------------- | ----------------------------------------------------------------------------- |
| `withPropsViewModel` and payload    | `component(Model, view)` and `constructor(readonly props: Props)`             |
| Per-view instance and parent lookup | Each mount owns a model, accessible to descendants with `inject(ParentModel)` |
| Services scoped to a subtree        | `static providers = [Images]` on the nearest common model                     |
| Connect an external scope           | `{ injector: connection.injector }` on the root component of a module         |
| Start once on the client            | `onMount(signal: AbortSignal)` on the component model                         |
| `unmountSignal`                     | `inject(DestroyRef).signal`                                                   |
| Cancel work or stop subscriptions   | `autorun(({ onCleanup }) => ...)`, `DestroyRef.onDestroy` or `ngOnDestroy`    |
| Find a child by ID from the root    | Move the shared action to a service at the nearest common parent              |

Props are shallow and stable. Read them from the model in a getter, `autorun` callback or JSX expression. Destructuring a primitive in the constructor takes a snapshot. Treat props as inputs and mutate observable model fields for local state. Functions and objects retain their original identities.

- React renders the model immediately, including on the server. Remove any previous `fallback` option to get full HTML. Keep it only for client-only construction. Even `{ fallback: null }` opts into that behavior.
- With `xmob()`, standalone `fetch`, `setTimeout` and `setInterval` calls in component model constructors wait for client mount in React and Solid. Move custom clients, field initializers that start work and calls with assigned results into [`onMount(signal)`](ssr.md#custom-startup-with-onmount). Use [`autorun` with `onCleanup`](reactions.md#restart-work-when-inputs-change) for work that follows prop changes. Prop changes in React still synchronize before paint.
- Solid creates the scope under the current owner. JSX children remain lazy, so they can resolve their parent model. Use a keyed boundary to restart the lifetime. React uses `key` for this purpose.
- Both adapters clean up on unmount. Hot replacement can recreate local models. For a shared application service or server request, create one injector outside the view, pass it as `injector` and destroy it at the end of the owning lifetime.

See [the shared view](../examples/file-list.tsx), [its models](../examples/review.ts) and [service lifetimes](scopes.md).

## Compatibility boundary

xmob covers the [documented API subset](api.md). Validate third-party packages that use undocumented MobX internals or require a specific MobX class identity.

- `configure` supports `enforceActions` with `never` (default), `observed` or `always` and emits warnings in development. See [production error codes](errors/index.md). Use [xmob DevTools for Chrome](devtools.md) to inspect development builds. The MobX DevTools protocol, `spy`, `intercept`, `observe`, legacy TypeScript decorators and global scheduler configuration are outside the current surface.
- Use standard `@observable accessor` decorators or explicit annotations. Use `observable.ref` for opaque or cyclic external data. Plain object and collection conversion expects acyclic input. `toJS` preserves back-references added after creation.
- Reactions execute synchronously and track reads before an `await`. Use an action for writes after an asynchronous boundary. Independent reactions can run in a different order than in MobX. If one value depends on another, express that dependency with a [computed getter](computed.md). Collection iteration can invalidate a whole collection.
- The React plugin targets synchronous function components in JSX files. React classes and arbitrary factories require a different integration. Solid retains its normal ownership and fine-grained evaluation rules.
- The two graphs of MobX and xmob are independent. Keep a reactive chain on one runtime, or bridge it explicitly. The alias option leaves packages such as `mobx-view-model` in place.

## Upgrading independent bundles

The current core uses version 4 of the internal graph. If a host and [independently built modules](modules.md#independent-bundles) share state or services, upgrade their copies of `@xmob/core` and deploy the rebuilt bundles together. Protocols 3 and 4 keep separate reaction queues and injection contexts. Applications with a single copy of core need no setup changes.

Call `makeObservable` or `makeAutoObservable` while the instance is still extensible. Each observable instance now stores its metadata under a non-enumerable symbol. It is visible to `Reflect.ownKeys` and `Object.getOwnPropertySymbols`. Use `Object.keys` to enumerate string fields and [the inspection API](api.md#inspect-a-value) to check observability.

## Migrating from Signals

If you used `refBox(value)`, import `observable` from `@xmob/core` and use `observable.box(value, { deep: false })`. Keep using `.get()` and `.set(next)`. Upgrade any installed copies of `@xmob/queries`, `@xmob/queries-api` and `@xmob/routing` together with core.

The older `@xmob/core/signals` entry point was removed before 1.0. If you used its callable signals, follow the table below. The shared graph and injection context also changed. Rebuild the host and its independently built microfrontends together.

The undocumented `$mobx`, `_getGlobalState` and `_isComputingDerivation` hooks are confined to the opt-in `mobx` alias. Use the [public inspection functions](api.md#inspect-a-value) to check observable values.

| Previous code                             | Core equivalent                                                    |
| ----------------------------------------- | ------------------------------------------------------------------ |
| `signal(value)` from `@xmob/core/signals` | `observable.box(value, { deep: false })`                           |
| `count()`, `count.set(n)`                 | `count.get()`, `count.set(n)`                                      |
| `count.update(n => n + 1)`                | `runInAction(() => count.set(count.get() + 1))`                    |
| `count.asReadonly()`                      | Pass `count.get` as a read-only callback                           |
| `computed(read, { equal })`               | `computed(read, { equals: equal })` and read with `.get()`         |
| `effect(cleanup => ...)`, `ref.destroy()` | `autorun(({ onCleanup }) => ...)`, then call the returned disposer |
| `batch(fn)`                               | `transaction(fn)`                                                  |

Use a [computed value](computed.md) for derived state. A computed value caches its result while observed and throughout an action or transaction. For custom box equality use `observable.box(value, { deep: false, equals })`. Native `AbortSignal` options and Solid's own primitives are unchanged.
