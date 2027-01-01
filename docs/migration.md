# Migrating from MobX

You can try xmob in a Vite app and keep your MobX imports while you test it. First, let Vite redirect those imports with `compat`. Once the app passes your checks, [switch the source files to xmob](#finish-the-migration).

[Copy the migration prompt for a coding agent](#migrate-with-an-ai-agent)

## Install the adapter for your framework {#install-xmob}

Pick the tab for your framework. Leave the MobX packages and the existing React or Solid plugin installed. You’ll still need them for the first check.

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

## Redirect imports in Vite {#mobx-imports}

Open `vite.config.ts` and add `xmob(...)` to the plugins list. Select the packages your app actually imports.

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

Vite redirects only exact matches for entries in `compat`. Imports from package subdirectories keep their original targets. Calling `xmob()` without options leaves MobX imports alone.

| Existing import   | Vite loads                                      |
| ----------------- | ----------------------------------------------- |
| `mobx`            | `@xmob/core/mobx` with legacy decorator support |
| `mobx-solid`      | `@xmob/solid`                                   |
| `mobx-react-lite` | `@xmob/react`                                   |

You can leave `tsconfig.json` as it is. TypeScript still uses the declarations from the installed MobX packages. You’ll get type checks against xmob when you replace the imports.

## Test the app before switching imports {#run-your-existing-application}

If the app uses MobX `observe`, replace those calls before the first run. xmob doesn’t export `observe`. For example, to load data when `store.id` changes, use [`reaction`](api/reaction.md).

```diff
- import { observe } from 'mobx';
+ import { reaction } from 'mobx';

- const stop = observe(store, 'id', change => load(change.newValue));
+ const stop = reaction(() => store.id, id => load(id));
```

The `compat` option redirects the import from `mobx`. Call `stop()` where you previously unsubscribed. Use `{ fireImmediately: true }` only if the original listener ran on subscription.

Check whether the handler needs intermediate values. If a single action changes `store.id` from `1` to `2` and then to `3`, `observe` calls both `load(2)` and `load(3)`. The reaction runs after the action finishes and calls only `load(3)`.

1. Restart the dev server. Open a page that reads a store, edit a value and check that the page reflects the change.
2. Run your usual tests and production build.
3. If the app renders on the server, load a page directly and check that the browser hydrates it and responds to a click.

The [Vite plugin](vite.md#mobx-compatibility) redirects imports in workers and nested dependencies too. If a test or the server behaves differently from the browser, check whether Vitest or SSR uses a separate config. Reuse the same Vite settings in each one.

## What may need changes {#compatibility-boundary}

xmob implements [part of the MobX API](api.md). Start with packages that call private MobX functions or check for a particular class with `instanceof`.

- **Diagnostics.** In development, [`configure`](api/configure.md) can warn about writes outside actions. The `enforceActions` options are `'never'` (default), `'observed'` and `'always'`. Inspect the running app with [xmob DevTools for Chrome](devtools.md). In production, look up the [error code](errors/index.md). xmob doesn’t support the MobX DevTools protocol, `spy`, `intercept`, `observe` or a global reaction scheduler.
- **Stores.** With `'mobx'` in `compat`, legacy decorators with `makeObservable(this)` still work. Before removing the alias, switch to [standard decorators](stores.md#standard-decorators) such as `@observable accessor` or explicit annotations. Deep conversion expects data without cycles. Keep external objects with cycles or private internals in `observable.ref`. `toJS` preserves back-references added after conversion.
- **Reactions.** By default, reactions run synchronously and track reads up to the first `await`. Wrap later writes in [`runInAction`](api/run-in-action.md). Iterating a collection can subscribe you to the entire collection. Independent reactions may run in a different order. If one reaction computes data for another, use a [computed getter](computed.md).
- **Error handling.** [`autorun` logs errors from its callback](errors/12.md) and keeps the subscription active. Pass `onError` to receive the original error in production. An unhandled error in `reaction` stops that subscription.
- **Components.** The [xmob Vite plugin](vite.md) recognizes synchronous React function components in JSX and TSX files. Check class components and custom component factories separately. In Solid, [read fields inside reactive expressions](solid.md#keep-reads-inside-reactive-expressions).
- **Dependencies.** Check the production bundle for a second runtime. MobX and xmob track changes independently. A library can bring its own copy of MobX or bypass an alias by importing a subpath. Packages such as `mobx-view-model` keep their own entry points.

### When the app and its modules ship separately {#upgrading-independent-bundles}

The current `@xmob/core` uses version 5 of the dependency graph protocol. If your app and [separately built modules](modules.md#independent-bundles) share state or services, update core in each build and deploy them together. Version 5 uses a separate reaction queue and injection context from version 4 and earlier protocols. With one copy of core you can keep your existing setup.

During a rolling update, even two releases that use protocol 5 can notify subscribers in a different order. This can happen when a standalone write refreshes a shared `computed` and an observation hook writes to an older build or starts a reaction there. Until both builds use the same release, wrap the original write in `transaction(() => source.set(value))` to defer the refresh.

Call `makeObservable` or `makeAutoObservable` before sealing or freezing an instance. xmob adds a non-enumerable symbol property for metadata. `Reflect.ownKeys` and `Object.getOwnPropertySymbols` can see it. Use `Object.keys` for enumerable string fields and the [inspection functions](api/is-observable.md) to check which fields are observable.

### Replace refBox and the old Signals API {#migrating-from-signals}

Replace `refBox(value)` with `observable.box(value, { deep: false })` and import `observable` from `@xmob/core`. Existing `.get()` and `.set(next)` calls stay the same. If your project uses `@xmob/queries`, `@xmob/queries-api` or `@xmob/routing`, update them along with core.

::: details If your code imports @xmob/core/signals

The `@xmob/core/signals` entry point was removed before 1.0. Use the table below to replace calls such as `count()`. The shared graph and injection context changed too, so rebuild the host app and its microfrontends together.

The private hooks `$mobx`, `_getGlobalState` and `_isComputingDerivation` are available only through the `mobx` alias. In your own code, use the [public inspection functions](api/is-observable.md).

| Previous code                             | Core equivalent                                                    |
| ----------------------------------------- | ------------------------------------------------------------------ |
| `signal(value)` from `@xmob/core/signals` | `observable.box(value, { deep: false })`                           |
| `count()`, `count.set(n)`                 | `count.get()`, `count.set(n)`                                      |
| `count.update(n => n + 1)`                | `runInAction(() => count.set(count.get() + 1))`                    |
| `count.asReadonly()`                      | Pass `count.get` as a read-only callback                           |
| `computed(read, { equal })`               | `computed(read, { equals: equal })` and read with `.get()`         |
| `effect(cleanup => ...)`, `ref.destroy()` | `const stop = autorun(({ onCleanup }) => ...)`, then call `stop()` |
| `batch(fn)`                               | `transaction(fn)`                                                  |

A [computed value](computed.md) caches its result while it has subscribers and during an action or transaction. To compare values in a box yourself, pass `observable.box(value, { deep: false, equals })`. Options that take a native `AbortSignal` and Solid’s own primitives work as before.

:::

## Move a component from mobx-view-model {#replacing-a-view-model}

If you’re replacing `mobx-view-model` with xmob’s component models, start with one component. Otherwise you can [skip to the import changes](#finish-the-migration).

Define `component(Model, view)` from `@xmob/core` at module scope in both React and Solid. Its model constructor receives the props. Look up services with `inject.get` in a field initializer or in the constructor.

Declare local shared services with `inject.scoped(Service, ...args)` in an ordinary model class. Pass `{ injector: root, providers: [Images] }` to [`component`](api/component.md#parameters-and-result) when configuring the composition root explicitly. The third argument also accepts [`fallback`](api/component.md#fallback).

When upgrading from a version with `@inject.model`, remove the decorator: move the parent injector and explicit providers into the options of `component` or `createModel`, or use `inject.scoped` for local class services. For models created through `inject`, `inject.factory` or `inject.lazy`, register any additional tokens in the current model injector before the first lookup. Use `inject.provide(Service, ...args)` instead if only descendants need it.

When upgrading xmob, replace existing `inject(Token)` lookups with `inject.get(Token)` or `inject.optional(Token)`. Replace `inject(DestroyRef)` with `inject.get(Injector)`. Upgrade the core, renderer and Vite plugin together.

```tsx
import { component, inject } from '@xmob/core';

class Images {
  avatar(id: string) {
    return '/api/avatar/' + encodeURIComponent(id);
  }
}

class Avatar {
  private images = inject.scoped(Images);

  constructor(readonly props: { id: string }) {}

  get url() {
    return this.images.avatar(this.props.id);
  }
}

export const Photo = component(Avatar, (avatar) => <img alt="Account" src={avatar.url} />);
```

Changing `props.id` preserves the `Avatar` instance. Use `inject.scoped(Service, props.id)` in the constructor for the initial value; later calls reuse the service. Pass the live props object or a getter function if the service needs the latest value. To recreate an entire model when the ID changes, use React’s `key` or a keyed Solid boundary. For work that needs cleanup and must restart, see [`autorun` with cleanup](reactions.md#restart-work-when-inputs-change). The [`autorun` test](../tests/solid-di.test.ts) covers request cancellation and late responses.

| What your code does today                         | How to do it in xmob                                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `withPropsViewModel` and payload                  | `component(Model, view)` and `constructor(readonly props: Props)`                           |
| Give each component a model its children can read | Each mount creates a model. Children get it with `inject.get(ParentModel)`.                 |
| Share a service within a subtree                  | Register the service by calling `inject.scoped(Images)` in the closest common parent model. |
| Use a module’s injector                           | Pass `{ injector: connection.injector }` to the module’s root `component`.                  |
| Run code once in the browser                      | Define [`onMount(signal: AbortSignal)`](api/component.md#lifetime) on the model.            |
| `unmountSignal`                                   | `inject.get(Injector).signal`                                                               |
| Cancel work or stop subscriptions                 | Use `autorun(({ onCleanup }) => ...)`, `Injector.onDestroy` or `ngOnDestroy`.               |
| Look up a child by ID to call a method            | Put the shared action in a service on the closest common parent.                            |

xmob updates the same props object in place. Read `this.props.id` in a getter, an `autorun` callback or JSX to see the latest ID. Copying the ID into a field in the constructor freezes that initial value. Props are shallow, so objects and functions keep their identity. Keep local edits in separate observable fields.

- **React and Solid.** Omit `fallback` to render the full component on the server. With `fallback: null`, the model is created only in the browser. React applies prop changes before paint.
- **Browser APIs.** With `xmob()`, standalone `fetch`, `setTimeout` and `setInterval` calls in model constructors wait for mount in both frameworks. Use [`onMount(signal)`](api/component.md#lifetime) for custom clients, calls whose results you store and work previously started in field initializers. To restart work when a prop changes, use [`autorun` with `onCleanup`](reactions.md#restart-work-when-inputs-change).
- **Solid.** The model injector belongs to the current Solid owner. Lazy JSX children can access the parent model. To recreate the model when the ID changes, use `<Show keyed>` in Solid or `key` in React.
- **Shared services.** The code that creates the parent passed to `component` or `createModel` owns it. Call `destroy()` when the application or request ends.

See [`FileList`](../examples/file-list.tsx) and [its models](../examples/review.ts) for an example of a [service shared with descendants](scopes.md).

## Switch to direct xmob imports {#finish-the-migration}

In Solid, `obs` is deprecated. With `xmob()` enabled, remove the wrapper and [read observables directly in JSX](solid.md#keep-reads-inside-reactive-expressions).

```diff
- import { obs } from 'mobx-solid';

  function Counter() {
-   const count = obs(() => store.count);
-   return <span>{count()}</span>;
+   return <span>{store.count}</span>;
  }
```

Replace the remaining MobX imports, including type imports and re-exports, with direct xmob imports. Import stores from the public `@xmob/core` entry point.

```diff
- import { makeAutoObservable, reaction } from 'mobx';
+ import { makeAutoObservable, reaction } from '@xmob/core';

- import { observer } from 'mobx-react-lite';
+ import { observer } from '@xmob/react';
```

Run type checks, tests and the production build again. Before uninstalling the old packages, check whether any dependency still imports them or lists them in `peerDependencies`.

Keep `xmob({ compat: ['mobx'] })` if a library still imports `mobx`. When the last library has migrated, remove `compat` and leave [`xmob()` next to the framework plugin](getting-started.md#add-xmob-to-an-existing-app).

## Migrate with an AI agent

If you’re using a coding agent, give it access to the project and paste the following prompt.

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

4. Replace MobX observe calls with reaction before testing compat.
   For example, change
   observe(store, 'id', change => load(change.newValue))
   to reaction(() => store.id, id => load(id)).
   Dispose of the reaction at the same point. Use
   { fireImmediately: true } only if the original listener ran
   on subscription. Adapt and test handlers that rely on every
   mutation, since reaction sees only the final value after an action.
   Keep the other imports and MobX packages in place for now.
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
