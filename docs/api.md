---
title: API
description: Look up an xmob function by package, check its arguments and return type, and try a TypeScript example.
---

# API {#api-by-package}

## @xmob/core

| Function                              | When to use it                                                               |
| ------------------------------------- | ---------------------------------------------------------------------------- |
| [`observable`](api/observable.md)     | Track changes to an object, collection or single value.                      |
| [`computed`](api/computed.md)         | Calculate a value on demand and notify readers only when the result changes. |
| [`action`](api/action.md)             | Wrap a function so reactions see all its changes together.                   |
| [`runInAction`](api/run-in-action.md) | Make a group of changes right now, for example after `await`.                |
| [`autorun`](api/autorun.md)           | Run a function now and repeat it when any observable it reads changes.       |
| [`reaction`](api/reaction.md)         | Watch one expression and run an effect when its result changes.              |
| [`when`](api/when.md)                 | Wait for a condition once, with a callback or a promise.                     |

### Set up a store {#stores-and-annotations}

- Call [`makeAutoObservable`](api/make-auto-observable.md) in the constructor to infer observable fields, computed getters, actions and flows.
- List individual members in [`makeObservable`](api/make-observable.md) for explicit control. Add new fields later with [`extendObservable`](api/extend-observable.md).
- Use [`observable.object`](api/observable.md#observable-object) for an object whose keys can change. Use [`observable.box`](api/observable-box.md) to read and write one value with `get()` and `set(value)`.
- Choose how to track each field with [`observable.deep`](api/observable.md#observable-deep), [`observable.ref`](api/observable.md#observable-ref), [`observable.shallow`](api/observable.md#observable-shallow) or [`observable.struct`](api/observable.md#observable-struct). Their [decorator names](api/observable.md#excluded-fields-and-decorators) are `observableDeep`, `observableRef`, `observableShallow` and `observableStruct`.
- Pick an equality check from [`comparer`](api/comparer.md) or import [`compareDefault`, `compareIdentity`, `compareShallow` or `compareStructural`](api/comparer.md#functions) directly. To compare a getter’s results by structure, use [`computed.struct` or `computedStruct`](api/computed.md#computed-struct).

### Collections and snapshots

- Store items in order with [`observable.array`](api/observable-array.md). It adds `remove`, `replace` and `clear` to the standard array methods.
- Track individual keys in an `ObservableMap` with [`observable.map`](api/observable-map.md). To track whether a value belongs to an `ObservableSet`, use [`observable.set`](api/observable-set.md).
- [`keys`, `values` and `entries`](api/collection-helpers.md#keys-values-and-entries) return arrays. Look up items with [`get` and `has`](api/collection-helpers.md#get-and-has), change them with [`set`](api/collection-helpers.md#set) and delete them with [`remove`](api/collection-helpers.md#remove).
- Take a snapshot of observable data with [`toJS`](api/to-js.md) to get plain objects and collections.

### Async actions and batches {#async-work-and-batching}

- Use [`flow`](api/flow.md) to run each step of a generator in an action and cancel the operation if needed. [`flowResult`](api/flow.md#flowresult) tells TypeScript about the promise. [`isFlowCancellationError`](api/flow.md#cancellation) checks for `FlowCancellationError`.
- Keep `this` when passing a method as a callback with [`action.bound` or `actionBound`](api/action.md#action-bound) and [`flow.bound` or `flowBound`](api/flow.md#flow-bound).
- Group writes with [`transaction`](api/transaction.md) to keep tracking reads. Wrap reads in [`untracked`](api/untracked.md) to leave them out of a subscription.
- In development, use [`configure`](api/configure.md) with `enforceActions: 'observed'` to warn about writes outside actions when the value has subscribers. Use `'always'` to check every write.

### Check what xmob tracks {#inspect-a-value}

[`isObservable(value)`](api/is-observable.md) checks the value itself. If `store.count` holds a number, `isObservable(store.count)` returns `false`. To check whether xmob tracks the `count` field, call [`isObservableProp(store, 'count')`](api/is-observable.md#properties).

| Check                     | Functions                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Object, array, map or set | [`isObservableObject`, `isObservableArray`, `isObservableMap`, `isObservableSet`](api/is-observable.md#containers) |
| Box or derived value      | [`isBoxedObservable`, `isComputed`](api/is-observable.md#containers)                                               |
| Computed getter           | [`isComputedProp`](api/is-observable.md#properties)                                                                |
| Wrapped function          | [`isAction`, `isFlow`](api/is-observable.md#functions)                                                             |

### Track an external source {#custom-tracking}

- Use [`createAtom` and `Atom`](api/create-atom.md) to tell xmob when external data changes. For a value xmob already tracks, use [`getAtom`](api/create-atom.md#getatom).
- Start listening when the first reader subscribes and stop when the last leaves with [`onBecomeObserved` and `onBecomeUnobserved`](api/create-atom.md#onbecomeobserved-and-onbecomeunobserved).
- Use [`Reaction`](api/reaction-class.md) in a custom renderer to decide when to track reads and how to schedule the next render.

### Components {#views}

[`component`](api/component.md) creates a model for each mount. [`observer`](api/observer.md) tracks reads in React and returns the original function in Solid. When importing either from `@xmob/core`, add [`xmob()` to Vite](vite.md).

The model’s [`onMount(signal)`](api/component.md#lifetime) method runs when the component mounts in the browser. Return a function to stop a timer or close a connection on unmount.

### Dependency injection

- [`inject(Class, ...args)`](api/inject.md#models) creates a new instance on each call. Use `inject.scoped(Class)` for one instance per injector and `inject.singleton(Class)` for one per root.
- `inject.factory` captures the current injector for later calls. [`inject.lazy`](api/inject.md#lazy) also defers loading the class until the first call.
- Register services with [`createInjector`](api/create-injector.md). Use [`inject.get(Injector)`](api/create-injector.md#lifetime) to access the abort `signal` and register cleanup callbacks with `onDestroy`.
- [`inject.get`](api/inject.md) resolves the nearest provider. If none is found, `inject.optional` returns `null`. Use [`inject.token` and `Injectable`](api/inject.md#injectiontoken-and-injectable) to define a token or register a class.
- Read the current injector or run a function with another one using [`getCurrentInjector` and `runInInjectionContext`](api/inject.md#injection-context). The same exports are available from `@xmob/core/di`.

### TypeScript types

Import these types with `import type` from `@xmob/core`. Follow a link to see how the corresponding function uses the type.

- **Fields** · [`CreateObservableOptions`](api/observable.md#options) · [`AnnotationsMap`, `AnnotationMapEntry`](api/make-observable.md#annotations)
- **Containers** · [`IObservableValue`](api/observable-box.md) · [`IObservableArray`](api/observable-array.md) · [`IObservableMapInitialValues`](api/observable-map.md) · [`IObservableSetInitialValues`](api/observable-set.md)
- **Derivations** · [`IComputedValue`, `IWritableComputedValue`](api/computed.md#signatures-and-return-values) · [`IComputedValueOptions`](api/computed.md#options) · [`IEqualsComparer`](api/comparer.md#functions)
- **Effects** · [`IAutorunOptions`](api/autorun.md#options) · [`IReactionOptions`](api/reaction.md#options) · [`IWhenOptions`](api/when.md#options-and-cancellation) · [`CancellablePromise`](api/flow.md)
- **Tracking** · [`IReactionDisposer`, `IReactionContext`](api/autorun.md#callback-and-return-value) · [`IReactionPublic`](api/reaction.md#parameters-and-return-value) · [`IAtom`, `Lambda`](api/create-atom.md#iatom)
- **Views** · [`ComponentOptions`, `ModelType`](api/component.md#parameters-and-result) · [`OnMount`](api/component.md#lifetime)
- **Injection** · [`Type`, `Provider`](api/create-injector.md#providers) · [`Token`, `InjectOptions`](api/inject.md#parameters-and-return-value)

## @xmob/core/model

Use [`createModel`](api/create-model.md) to test a model or attach it to your own renderer. The returned `ModelScope` gives you the `model` and its `injector`. Call `update(props)` to pass new props and `destroy()` to release a model you created directly.

## @xmob/core/modules

[`createModule`](api/create-module.md) lets the app load a plugin on demand. A `ModuleLoader` supplies a `Module`. Its `mount` function receives a `ModuleContext`. Call `disconnect()` on the `ModuleConnection` returned by `connect` to unload the plugin.

## @xmob/queries

- Read cached data with [`query`](api/query.md), load one page at a time with [`infiniteQuery`](api/infinite-query.md) and track the progress of a write with [`mutation`](api/mutation.md).
- Create a shared cache with [`createQueryClient`](api/create-query-client.md) and register the client under `QUERY_CLIENT`. To customize the client, extend `BaseQueryClient`. [`hashQueryKey`](api/create-query-client.md#hashquerykey) turns a query key into a cache identifier.

## @xmob/queries-api

- Send HTTP requests through [`Endpoint` and `HttpClient`](queries-api.md#use-the-generated-endpoints). Provide your own transport under `HTTP_CLIENT`.
- Call `request` directly on a generated endpoint or convert it with [`toQuery`, `toMutation`](queries-api.md#reactive-reads-and-writes) or [`toInfiniteQuery`](queries-api.md#load-more-pages). Refresh related data with `invalidateEndpoints`.
- Configure and run the generator with [`defineConfig` and `generateApi`](queries-api.md#generator-options) from `@xmob/queries-api/cli`. For tests, import [Vitest mocks, request capture tools and MSW handlers](queries-api.md#test-endpoints) from `@xmob/queries-api/testing`.

## @xmob/routing

- Create a router with [`createRouter`](api/create-router.md) or get it in a model with `inject.get(ROUTER)`. Define typed paths, virtual routes and groups.
- Choose a history implementation or block navigation with [`createBrowserHistory`, `createHashHistory`, `createMemoryHistory` and `blockHistoryWhile`](routing.md#choose-and-block-a-history).
- Read query parameters with [`createQueryParams`](routing.md#work-with-query-parameters). Add [Zod schemas](routing.md#validate-query-parameters-with-zod) if you need validation.

## @xmob/vite-plugin

Add [`xmob(options?)`](vite.md#options) to the Vite plugins. The package exports it by name and as the default. Use `XmobOptions` to select the framework or set compatibility aliases.

## React and Solid adapters

- [`@xmob/react`](react.md#explicit-tracking) exports `observer`, `Observer`, `useObserver`, `useLocalObservable`, `enableStaticRendering` and `isUsingStaticRendering`.
- [`@xmob/solid`](solid.md#keep-reads-inside-reactive-expressions) exports `enableObservableTracking` and `disableObservableTracking`. The `obs` helper is deprecated.

## @xmob/core/mobx

The [MobX compatibility alias](migration.md#mobx-imports) uses this entry for the store namespace and integration hooks. For new application code, import from `@xmob/core`.

## @xmob/core/cli

Installing `@xmob/core` gives you the `xmob` command. Run it from the directory where you want to create the files.

```sh
pnpm exec xmob generate component UserCard
pnpm exec xmob generate model Session
pnpm exec xmob generate --help
```

- `component UserCard` creates `user-card/index.tsx` and `user-card/model/vm.ts`. The [React or Solid view](models.md) uses `UserCardVM`. Edit `UserCardProps` in `vm.ts` to add props.
- `model Session` creates a standalone `Session` class in `session/model.ts`. Add dependencies with [`inject.scoped` or `inject.get`](api/inject.md#models) when needed.

Both commands accept PascalCase or kebab-case names and preserve existing files. For an OpenAPI client, use [`xmob generate api`](queries-api.md#install-and-generate).

To add a generator, put its description and module path in `commands.generate`. Export an async `run({ cwd, args })` handler from that module.

The Node entry exports `runCli`, `commands`, `CommandRegistry`, `CommandHandler` and `CommandContext`.
