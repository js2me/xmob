# Migrating from MobX

Try xmob in your existing Vite app without changing your imports. Start with `compat`, run your tests, then [switch to direct xmob imports](#finish-the-migration).

[Copy AI migration prompt](#migrate-with-an-ai-agent)

## Install xmob

Choose your framework. Keep your existing framework plugin and MobX packages installed for now.

::: code-group

```sh [Solid]
npm install @xmob/core @xmob/solid
npm install -D @xmob/vite-plugin
```

```sh [React]
npm install @xmob/core @xmob/react
npm install -D @xmob/vite-plugin
```

:::

## Enable MobX compatibility {#mobx-imports}

Add `xmob` alongside your framework plugin in `vite.config.ts`.

::: code-group

```ts [Solid]
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import xmob from '@xmob/vite-plugin';

export default defineConfig({
  plugins: [xmob({ compat: ['mobx', 'mobx-solid'] }), solid()],
});
```

```ts [React]
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';

export default defineConfig({
  plugins: [xmob({ compat: ['mobx', 'mobx-react-lite'] }), react()],
});
```

:::

**Keep your existing imports.** Vite redirects only the exact package names in `compat`. Plain `xmob()` leaves MobX imports alone.

| Existing import   | Vite loads        |
| ----------------- | ----------------- |
| `mobx`            | `@xmob/core/mobx` |
| `mobx-solid`      | `@xmob/solid`     |
| `mobx-react-lite` | `@xmob/react`     |

**TypeScript** continues to read the types from your installed MobX packages. Leave `tsconfig.json` unchanged. Once you switch the imports, TypeScript will check them against xmob's types.

## Run your existing application

Restart the dev server and run your usual tests. Open a screen that reads a store, change a value and check that the UI updates. Run your production build and check server rendering and hydration if your app uses them.

The [Vite plugin](vite.md#mobx-compatibility) also redirects imports in workers and nested dependencies. If you have a separate Vitest or SSR config, reuse the app's Vite configuration there too.

## Check compatibility {#compatibility-boundary}

xmob supports a [subset of the MobX API](api.md). Check third-party packages that use undocumented MobX internals or depend on a specific MobX class identity.

- `configure` supports `enforceActions` with `never` (default), `observed` or `always` and emits warnings in development. See [production error codes](errors/index.md). Use [xmob DevTools for Chrome](devtools.md) to inspect development builds. The MobX DevTools protocol, `spy`, `intercept`, `observe`, legacy TypeScript decorators and global scheduler configuration are outside the current surface.
- Use standard `@observable accessor` decorators or explicit annotations. Use `observable.ref` for opaque or cyclic external data. Plain object and collection conversion expects acyclic input. `toJS` preserves back-references added after creation.
- Reactions execute synchronously and track reads before an `await`. Use an action for writes after an asynchronous boundary. Independent reactions can run in a different order than in MobX. If one value depends on another, express that dependency with a [computed getter](computed.md). Collection iteration can invalidate a whole collection.
- The React plugin targets synchronous function components in JSX files. React classes and arbitrary factories require a different integration. Solid retains its normal ownership and fine-grained evaluation rules.
- MobX and xmob track changes independently. Check your production bundle for a second runtime, especially if a library bundles MobX or imports it through a deep path. Packages such as `mobx-view-model` keep their own entry points.

### Upgrading independent bundles

The current core uses version 4 of the internal graph. If a host and [independently built modules](modules.md#independent-bundles) share state or services, upgrade their copies of `@xmob/core` and deploy the rebuilt bundles together. Protocols 3 and 4 keep separate reaction queues and injection contexts. Applications with a single copy of core need no setup changes.

Call `makeObservable` or `makeAutoObservable` while the instance is still extensible. Each observable instance now stores its metadata under a non-enumerable symbol. It is visible to `Reflect.ownKeys` and `Object.getOwnPropertySymbols`. Use `Object.keys` to enumerate string fields and [the inspection API](api/is-observable.md) to check observability.

### Migrating from Signals

If you used `refBox(value)`, import `observable` from `@xmob/core` and use `observable.box(value, { deep: false })`. Keep using `.get()` and `.set(next)`. Upgrade any installed copies of `@xmob/queries`, `@xmob/queries-api` and `@xmob/routing` together with core.

::: details Replacements for the old Signals API

The older `@xmob/core/signals` entry point was removed before 1.0. If you used its callable signals, follow the table below. The shared graph and injection context also changed. Rebuild the host and its independently built microfrontends together.

The undocumented `$mobx`, `_getGlobalState` and `_isComputingDerivation` hooks are confined to the opt-in `mobx` alias. Use the [public inspection functions](api/is-observable.md) to check observable values.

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

:::

## Migrate view models {#replacing-a-view-model}

This step is optional. If you use `mobx-view-model` and want xmob to manage model lifetimes, start with one view. Otherwise, [finish the migration](#finish-the-migration).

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

## Finish the migration

In Solid, `obs` is deprecated. With `xmob()` enabled, remove the wrapper and [read observables directly in JSX](solid.md#keep-reads-inside-reactive-expressions).

```diff
- import { obs } from 'mobx-solid';

  function Counter() {
-   const count = obs(() => store.count);
-   return <span>{count()}</span>;
+   return <span>{store.count}</span>;
  }
```

**Replace the remaining MobX imports in your own code with direct xmob imports.** Update type imports and re-exports too. Use the public `@xmob/core` entry for stores.

```diff
- import { makeAutoObservable, reaction } from 'mobx';
+ import { makeAutoObservable, reaction } from '@xmob/core';

- import { observer } from 'mobx-react-lite';
+ import { observer } from '@xmob/react';
```

Run the type checker, tests and production build again. Remove the old packages once your code and your dependencies no longer need them. Check peer dependencies before uninstalling MobX.

If a library still imports `mobx`, keep `xmob({ compat: ['mobx'] })` for it. Once the last dependency has migrated, remove `compat` and keep [`xmob()` alongside your framework plugin](getting-started.md#add-xmob-to-an-existing-app).

## Migrate with an AI agent

Copy this prompt into a coding agent with access to your project.

::: code-group

```text [Migrate]
Migrate this project from MobX to xmob.

Read the official documentation first.

https://js2me.github.io/xmob/migration.html
https://js2me.github.io/xmob/api.html
https://js2me.github.io/xmob/vite.html

Analyze the project's dependencies, source code, framework,
Vite configuration and test setup before making changes.

1. Identify every MobX dependency, import, re-export,
   decorator and third-party integration.

2. Install @xmob/core, @xmob/vite-plugin and the appropriate
   framework adapter using the existing package manager.

3. Enable compatibility in the existing Vite configuration.
   For Solid use xmob({ compat: ['mobx', 'mobx-solid'] }).
   For React use xmob({ compat: ['mobx', 'mobx-react-lite'] }).

4. Keep existing imports and MobX packages initially.
   Run the existing tests and verify application behavior.

5. In Solid with xmob() tracking enabled, replace deprecated
   obs wrappers with direct JSX reads or Solid's createMemo.
   Replace remaining application imports from mobx with @xmob/core,
   mobx-solid with @xmob/solid and mobx-react-lite with
   @xmob/react. Include type imports and re-exports.

6. Identify unsupported APIs and migrate them using documented
   xmob equivalents. Preserve application behavior, reactivity,
   component lifecycles and cleanup semantics.

7. Remove unnecessary MobX dependencies. Keep compat enabled
   only for third-party dependencies that still require it.

8. Run type checking, tests and production builds. Verify SSR,
   hydration and workers where applicable. Check that the
   application does not bundle multiple reactive runtimes.

Preserve existing business logic, architecture and unrelated
user changes. Do not introduce unnecessary abstractions,
TypeScript path aliases, mocks or weakened tests.

Complete the migration and fix any regressions you introduce.

Report the changes, verification results, remaining MobX
dependencies and any unresolved compatibility issues.
```

:::
