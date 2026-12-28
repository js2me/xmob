---
title: API reference
description: Find xmob functions by name, with call signatures, return types, options and TypeScript examples.
---

# API reference {#api-by-package}

## @xmob/core

| Export                                | Use it to                                                      |
| ------------------------------------- | -------------------------------------------------------------- |
| [`observable`](api/observable.md)     | Create reactive state from a value, record or collection.      |
| [`computed`](api/computed.md)         | Derive a value on demand and skip updates when it stays equal. |
| [`action`](api/action.md)             | Wrap a function so its writes reach readers together.          |
| [`runInAction`](api/run-in-action.md) | Run a batch immediately, including after an `await`.           |
| [`autorun`](api/autorun.md)           | Run now and again when a value read by the callback changes.   |
| [`reaction`](api/reaction.md)         | Run an effect when a selected result changes.                  |
| [`when`](api/when.md)                 | Wait for a condition once, with a callback or promise.         |

### Stores and annotations

- [`makeAutoObservable`](api/make-auto-observable.md) infers fields, computed getters, actions and flows on an instance.
- [`makeObservable`](api/make-observable.md) instruments only the members you list. [`extendObservable`](api/extend-observable.md) adds new members.
- [`observable.object`](api/observable.md#observable-object) creates a record with dynamic keys. [`observable.box`](api/observable-box.md) holds a single value with `get` and `set`.
- Choose [`observable.deep`](api/observable.md#observable-deep), [`observable.ref`](api/observable.md#observable-ref), [`observable.shallow`](api/observable.md#observable-shallow) or [`observable.struct`](api/observable.md#observable-struct) per field. The [named decorators](api/observable.md#excluded-fields-and-decorators) are `observableDeep`, `observableRef`, `observableShallow` and `observableStruct`.
- [`comparer`](api/comparer.md) groups four equality checks, also exported as [`compareDefault`, `compareIdentity`, `compareShallow` and `compareStructural`](api/comparer.md#functions). Use [`computed.struct` or `computedStruct`](api/computed.md#computed-struct) for getters.

### Collections and snapshots

- [`observable.array`](api/observable-array.md) keeps an ordered list with `remove`, `replace` and `clear`.
- [`observable.map`](api/observable-map.md) creates an `ObservableMap` with per-key tracking. [`observable.set`](api/observable-set.md) creates an `ObservableSet` for membership.
- [`keys`, `values` and `entries`](api/collection-helpers.md#keys-values-and-entries) return arrays. Read with [`get` and `has`](api/collection-helpers.md#get-and-has), write with [`set`](api/collection-helpers.md#set) or [`remove`](api/collection-helpers.md#remove).
- [`toJS`](api/to-js.md) copies observable data into ordinary objects and collections.

### Async work and batching

- [`flow`](api/flow.md) wraps a generator in cancellable actions. [`flowResult`](api/flow.md#flowresult) exposes the promise type. [`isFlowCancellationError`](api/flow.md#cancellation) identifies a `FlowCancellationError`.
- Bind callbacks with [`action.bound` or `actionBound`](api/action.md#action-bound) and [`flow.bound` or `flowBound`](api/flow.md#flow-bound).
- [`transaction`](api/transaction.md) batches writes while preserving tracking. [`untracked`](api/untracked.md) excludes reads from tracking.
- [`configure`](api/configure.md) sets development warnings for writes outside actions.

### Inspect a value

Given `const order = observable({ price: 4 })`, [`isObservable(order)`](api/is-observable.md) returns `true`. Checking `order.price` alone tests the number `4` and returns `false`. To check the field, call [`isObservableProp(order, 'price')`](api/is-observable.md#properties).

| Check                     | Functions                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Object, array, map or set | [`isObservableObject`, `isObservableArray`, `isObservableMap`, `isObservableSet`](api/is-observable.md#containers) |
| Box or derived value      | [`isBoxedObservable`, `isComputed`](api/is-observable.md#containers)                                               |
| Computed getter           | [`isComputedProp`](api/is-observable.md#properties)                                                                |
| Wrapped function          | [`isAction`, `isFlow`](api/is-observable.md#functions)                                                             |

### Custom tracking

- [`createAtom` and `Atom`](api/create-atom.md) connect external sources. [`getAtom`](api/create-atom.md#getatom) retrieves an existing atom.
- [`onBecomeObserved` and `onBecomeUnobserved`](api/create-atom.md#onbecomeobserved-and-onbecomeunobserved) follow the first and last reader.
- [`Reaction`](api/reaction-class.md) lets a renderer control tracking and invalidation.

### Views

[`component`](api/component.md) gives each mounted view a model. [`observer`](api/observer.md) explicitly tracks a React view and preserves the original view in Solid. Both imports from `@xmob/core` require [`xmob()` in Vite](vite.md).

### Dependency injection

- [`createInjector` and `Injector`](api/create-injector.md) own providers. [`DestroyRef`](api/create-injector.md#destroyref) exposes cleanup and an abort signal.
- [`inject`](api/inject.md) resolves a service. Define [`InjectionToken` and `Injectable`](api/inject.md#injectiontoken-and-injectable) for shared dependencies.
- [`getCurrentInjector` and `runInInjectionContext`](api/inject.md#injection-context) inspect or set the current scope. The same DI exports are available from `@xmob/core/di`.

### TypeScript types

Use `import type` from `@xmob/core`. Each link opens the API that uses the type.

- **Fields** · [`CreateObservableOptions`](api/observable.md#options) · [`AnnotationsMap`, `AnnotationMapEntry`](api/make-observable.md#annotations)
- **Containers** · [`IObservableValue`](api/observable-box.md) · [`IObservableArray`](api/observable-array.md) · [`IObservableMapInitialValues`](api/observable-map.md) · [`IObservableSetInitialValues`](api/observable-set.md)
- **Derivations** · [`IComputedValue`, `IWritableComputedValue`](api/computed.md#signatures-and-return-values) · [`IComputedValueOptions`](api/computed.md#options) · [`IEqualsComparer`](api/comparer.md#functions)
- **Effects** · [`IAutorunOptions`](api/autorun.md#options) · [`IReactionOptions`](api/reaction.md#options) · [`IWhenOptions`](api/when.md#options-and-cancellation) · [`CancellablePromise`](api/flow.md)
- **Tracking** · [`IReactionDisposer`, `IReactionContext`](api/autorun.md#callback-and-return-value) · [`IReactionPublic`](api/reaction.md#parameters-and-return-value) · [`IAtom`, `Lambda`](api/create-atom.md#iatom)
- **Views** · [`ComponentOptions`, `ModelType`](api/component.md#parameters-and-result) · [`OnMount`](api/component.md#lifetime)
- **Injection** · [`Type`, `Provider`](api/create-injector.md#providers) · [`Token`, `InjectOptions`](api/inject.md#parameters-and-return-value)

## @xmob/core/model

[`createModel`](api/create-model.md) returns a `ModelScope` for tests and custom hosts with `model`, `injector`, `update` and `destroy`.

## @xmob/core/modules

[`createModule`](api/create-module.md) connects and disconnects plugins and lazy features. Each `ModuleLoader` supplies a `Module` with a `mount` function that receives a `ModuleContext`. `connect` returns a `ModuleConnection`.

## @xmob/queries

- [`query`](api/query.md) reads a cached result. [`infiniteQuery`](api/infinite-query.md) loads pages. [`mutation`](api/mutation.md) runs writes and tracks their progress.
- [`createQueryClient`](api/create-query-client.md) creates a shared cache. Provide it through `QUERY_CLIENT` or extend `BaseQueryClient`. [`hashQueryKey`](api/create-query-client.md#hashquerykey) computes cache identity.

## @xmob/queries-api

- [`Endpoint` and `HttpClient`](queries-api.md#use-the-generated-endpoints) issue HTTP requests. Configure transport through `HTTP_CLIENT`.
- Generated endpoints expose `request`, [`toQuery`, `toMutation`](queries-api.md#reactive-reads-and-writes) and [`toInfiniteQuery`](queries-api.md#load-more-pages). Use `invalidateEndpoints` to refresh related reads.
- `@xmob/queries-api/cli` exports [`defineConfig` and `generateApi`](queries-api.md#generator-options). `@xmob/queries-api/testing` provides [Vitest mocks, request capture and MSW handlers](queries-api.md#test-endpoints).

## @xmob/routing

- [`createRouter` and `ROUTER`](api/create-router.md) provide a router for typed paths, virtual routes and groups.
- [`createBrowserHistory`, `createHashHistory`, `createMemoryHistory` and `blockHistoryWhile`](routing.md#choose-and-block-a-history) manage navigation independently.
- [`createQueryParams`](routing.md#work-with-query-parameters) reads URL values. [Zod schemas](routing.md#validate-query-parameters-with-zod) are optional.

## @xmob/vite-plugin

[`xmob(options?)`](vite.md#options) is the default and named export. `XmobOptions` selects the framework and compatibility aliases.

## React and Solid adapters

- [`@xmob/react`](react.md#explicit-tracking) exports `observer`, `Observer`, `useObserver`, `useLocalObservable`, `enableStaticRendering` and `isUsingStaticRendering`.
- [`@xmob/solid`](solid.md#keep-reads-inside-reactive-expressions) exports `enableObservableTracking` and `disableObservableTracking`. The `obs` helper is deprecated.

## @xmob/core/mobx

The [MobX compatibility alias](migration.md#mobx-imports) loads the store namespace and integration hooks from this entry. Import application APIs from `@xmob/core`.

## @xmob/core/cli

The `xmob` binary runs [generators](queries-api.md#install-and-generate). Run `xmob generate --help` to list them. The Node entry exports `runCli`, `commands`, `CommandRegistry`, `CommandHandler` and `CommandContext`. To add a generator, register its description and module entry in `commands.generate`. The module exports an async `run({ cwd, args })` handler.
