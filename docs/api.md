# API by package

Start with `@xmob/core`. Its store API works in TypeScript without a renderer. For JSX, install the adapter for your framework and add [`xmob()` to Vite](vite.md). Application code can keep importing from the core in both frameworks.

## @xmob/core

| Task                                                        | Exports                                                                                                                  |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| [Create observable state](stores.md)                        | `observable`, `observable.object`, `observable.box`, `makeAutoObservable`, `makeObservable`, `extendObservable`          |
| [Choose conversion depth](stores.md#choose-what-to-observe) | `observable.deep`, `observable.ref`, `observable.shallow`, `observable.struct`                                           |
| [Use standard decorators](stores.md#standard-decorators)    | `observableDeep`, `observableRef`, `observableShallow`, `observableStruct`, `computedStruct`, `actionBound`, `flowBound` |
| [Manage collections](collections.md)                        | `observable.array`, `observable.map`, `observable.set`, `ObservableMap`, `ObservableSet`                                 |
| [Work with dynamic data](collections.md#dynamic-fields)     | `keys`, `values`, `entries`, `get`, `has`, `set`, `remove`, `toJS`                                                       |
| [Batch updates](actions.md)                                 | `action`, `action.bound`, `runInAction`, `transaction`, `untracked`, `configure`                                         |
| [Run asynchronous steps](actions.md#cancel-a-flow)          | `flow`, `flow.bound`, `flowResult`, `FlowCancellationError`, `isFlowCancellationError`                                   |
| [Derive values](computed.md)                                | `computed`, `computed.struct`, `comparer`, `compareDefault`, `compareIdentity`, `compareShallow`, `compareStructural`    |
| [Subscribe to changes](reactions.md)                        | `autorun`, `reaction`, `when`                                                                                            |
| [Connect an external source](atoms.md)                      | `createAtom`, `getAtom`, `Atom`, `Reaction`, `onBecomeObserved`, `onBecomeUnobserved`                                    |
| [Define views](models.md)                                   | `component`, `observer`, `ComponentOptions`, `ModelType`, `OnMount`                                                      |

### Inspect a value

`isObservable` tests whether a value participates in the graph. Use `isObservableObject`, `isObservableArray`, `isObservableMap`, `isObservableSet` or `isBoxedObservable` for a specific representation. Check members with `isObservableProp` and `isComputedProp`. Check a computed value, action or flow with `isComputed`, `isAction` or `isFlow`.

### TypeScript types

- Stores and containers use `CreateObservableOptions`, `AnnotationsMap`, `AnnotationMapEntry`, `IObservableValue`, `IObservableArray`, `IObservableMapInitialValues` and `IObservableSetInitialValues`.
- Computed values use `IComputedValue`, `IWritableComputedValue`, `IComputedValueOptions` and `IEqualsComparer`.
- Subscriptions expose `IAutorunOptions`, `IReactionOptions`, `IWhenOptions`, `IReactionDisposer`, `IReactionPublic`, `IAtom` and `Lambda`.
- `CancellablePromise` describes the returned promises of flows and predicate-only `when` calls.

### Dependency injection

[Create scopes and services](di.md) with `createInjector`, `Injector`, `Injectable`, `InjectionToken`, `inject`, `DestroyRef`, `getCurrentInjector` and `runInInjectionContext`. Use `Type`, `Token`, `Provider` and `InjectOptions` for reusable provider definitions. The same exports are available from `@xmob/core/di` for compatibility.

## @xmob/core/signals

| Export                        | Usage                                                                |
| ----------------------------- | -------------------------------------------------------------------- |
| `signal(initial, { equal }?)` | Call to read. Use `set`, `update` and `asReadonly` to manage writes. |
| `computed(read, { equal }?)`  | Read a lazy derivation by calling it                                 |
| `effect(run, options?)`       | Register cleanup in the callback and call `destroy()` to stop        |
| `batch(fn)`, `untracked(fn)`  | Group writes or avoid adding a dependency                            |

See [signals and effects](signals.md). The public types are `Signal`, `WritableSignal`, `SignalOptions`, `EffectRef` and `EffectOptions`.

## @xmob/core/model

[`createModel(Model, initialProps, options?)`](testing.md#test-a-model-without-a-renderer) returns a `ModelScope` with `model`, `injector`, `update(nextProps)` and `destroy()`. Pass `{ deferred: true }` for explicit activation in a custom host.

## @xmob/core/modules

[`createModule(parent?)`](modules.md) returns `connect`, `disconnect` and `destroy` for managing microfrontends. A `ModuleLoader` supplies a `Module` whose `mount` function receives a `ModuleContext`. Calling `connect` returns a `ModuleConnection`.

## @xmob/queries

[Queries and mutations](queries.md) use `query(options)`, `mutation(fn, options?)` and `createQueryClient(options?)`. These factories return `Query<TData, TError>`, `Mutation<TData, TVariables, TError>` and `QueryClient`. Provide a client through `QUERY_CLIENT` or pass `client` in the options. Extend `BaseQueryClient` to customize the default implementation.

## @xmob/routing

[Routing and navigation](routing.md) start with `createRouter(options?)` or the `ROUTER` injection token. Declare typed paths with `router.route`, overlays with `router.virtual` and groups with `router.group`. Call `start()` to resolve the initial URL. The public types include `Router`, `Route`, `VirtualRoute`, `RouteGroup`, `PathParams`, `InputParams` and `Navigation`.

Use `createBrowserHistory`, `createHashHistory`, `createMemoryHistory` and `blockHistoryWhile` independently. Read URL fields with `createQueryParams`, `codecs` or a custom `QueryCodec<T>`.

## @xmob/vite-plugin

Import the default or named `xmob` function. `XmobOptions` controls the [framework selection and compatibility aliases](vite.md#options). The plugin runs at build time.

## React and Solid adapters

Install `@xmob/react` for [React](react.md) or `@xmob/solid` for [Solid](solid.md). Vite loads the selected adapter. New components can use `component` or plain JSX with observable reads.

For migrations, the React adapter also exposes `observer`, `Observer`, `useObserver`, `useLocalObservable`, `enableStaticRendering` and `isUsingStaticRendering`. The Solid adapter exposes `obs`, `enableObservableTracking` and `disableObservableTracking`. See [MobX import aliases](migration.md#mobx-imports) before replacing dependencies.
