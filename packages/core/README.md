# @xmob/core

`@xmob/core` is a **drop-in replacement for MobX** in apps that use the [supported APIs](https://js2me.github.io/xmob/migration.html#compatibility-boundary). The full core, including dependency injection, is **[under 8 KB gzipped](https://js2me.github.io/xmob/testing.html#bundle-size)** and has no runtime dependencies. Use ESM and an ES2022 runtime.

```sh
npm install @xmob/core
```

For JSX, follow the [React](https://www.npmjs.com/package/@xmob/react) or [Solid](https://www.npmjs.com/package/@xmob/solid) setup to enable automatic tracking in Vite. For reactive queries and mutations, add [`@xmob/queries`](https://www.npmjs.com/package/@xmob/queries).

```ts
import { autorun, observable, runInAction } from '@xmob/core';

const state = observable({ files: ['README.md'], reviewed: new Set<string>() });
const stop = autorun(() => {
  console.log(state.files.filter((file) => !state.reviewed.has(file)));
});

runInAction(() => {
  state.files.push('index.ts');
  state.reviewed.add('README.md');
});
stop();
```

For a fixed source, import [`subscribe`](https://js2me.github.io/xmob/api/autorun.html#subscribe) from `@xmob/core/subscribe`. Pass an observable box or computed value and a listener. The listener immediately receives the current value. Subsequent updates share one read across listeners. Call the returned disposer to stop, or register it with `injector.onDestroy(stop)`. The injector does not stop this subscription automatically.

## Command line

Core installs the `xmob` command. With Node.js 24, run these commands from the directory where you want to create the files.

```sh
pnpm exec xmob generate component UserCard
pnpm exec xmob generate model Session
pnpm exec xmob generate --help
```

- `component UserCard` creates the React or Solid view in `user-card/index.tsx` and its `UserCardVM` class and `UserCardProps` type in `user-card/model/vm.ts`. Use the [xmob Vite plugin](https://www.npmjs.com/package/@xmob/vite-plugin) to render the component.
- `model Session` creates `session/model.ts` with an exported `Session` class. Its `@inject.model()` decorator accepts optional `providers` and `injector` settings.
- [`generate api`](https://github.com/js2me/xmob/blob/main/docs/queries-api.md) generates an HTTP client with `@xmob/queries-api` and `swagger-typescript-api`.

The component and model commands accept PascalCase or kebab-case names, print each created path and stop if a target already exists. Use `--help` after a command for its arguments.

## Stores

`makeAutoObservable(this, overrides?, options?)` turns own fields into observables, getters into computed values and methods into auto actions. Pass `false` for individual fields to exclude them. Use `{autoBind: true}` as the third argument to pass methods directly to event handlers.

```ts
import { action, computed, makeObservable, observable } from '@xmob/core';

class Progress {
  done = 0;
  total = 10;

  constructor() {
    makeObservable(this, {
      done: observable,
      total: observable,
      finished: computed,
      advance: action.bound,
    });
  }

  get finished() {
    return this.done >= this.total;
  }

  advance() {
    this.done++;
  }
}
```

Standard decorators are another option. Use TypeScript 5.5+ with `experimentalDecorators` disabled. No constructor call is needed with this style.

```ts
import { actionBound, computed, observable } from '@xmob/core';

class Progress {
  @observable accessor done = 0;
  @computed get finished() {
    return this.done >= 10;
  }
  @actionBound advance() {
    this.done++;
  }
}
```

| Area        | APIs                                                                                                                                                                                            |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| State       | `observable`, `observable.object`, `observable.box`, `observable.array`, `observable.map`, `observable.set`, `extendObservable`                                                                 |
| Annotations | `observable.ref`, `observable.shallow`, `observable.deep`, `observable.struct`, `computed.struct`, `action.bound`, `flow.bound` and their named forms such as `observableRef` and `actionBound` |
| Derivations | `computed(fn, { equals, set, keepAlive })`, `autorun`, `reaction`, `when`, `untracked`                                                                                                          |
| Updates     | `action`, `runInAction`, `transaction`, `flow`, `flowResult`, `isFlowCancellationError`                                                                                                         |
| Collections | `keys`, `values`, `entries`, `get`, `has`, `set`, `remove`, `toJS`                                                                                                                              |
| Equality    | `comparer.default`, `comparer.identity`, `comparer.shallow`, `comparer.structural`, `compareDefault`, `compareIdentity`, `compareShallow`, `compareStructural`                                  |
| Observation | `createAtom`, `Reaction`, `getAtom`, `onBecomeObserved`, `onBecomeUnobserved`, `isObservable`, `isObservableProp`, `isComputed`, `isAction`                                                     |

Plain nested objects, arrays, maps and sets are enhanced recursively. `observable.ref` tracks replacement, `observable.shallow` tracks the immediate container and `observable.struct` compares assignments structurally. Class instances retain their identity. Make their fields observable in their own constructors. Use `observable({})` or `observable.map()` for dynamic keys.

Use `observable.box(value)` for a single value. Read it with `.get()` and update it with `.set(next)`. For a snapshot that should keep its original identity, use `observable.box(value, { deep: false })`. Only replacing the value triggers an update.

## Timing and lifetime

Reads during a synchronous tracked function subscribe to its current dependencies. An action batches changes and runs untracked. `transaction` batches while retaining tracking. Computed values are lazy. They share a result while observed and within the same action or transaction. Changing an input updates the result on the next read. For independent reads without observers, [`keepAlive: true`](https://js2me.github.io/xmob/computed.html#keep-a-result-between-independent-reads) retains both the result and its subscriptions. `computed(fn).get()` reads a value. Supply a `set` option to make it writable.

```ts
import { observable, reaction, when } from '@xmob/core';

const count = observable.box(0);
const controller = new AbortController();
const stop = reaction(
  () => count.get(),
  (next, previous) => console.log(previous, next),
  { fireImmediately: true, signal: controller.signal },
);
const ready = when(() => count.get() > 0, { timeout: 1000 });
count.set(1);
await ready;
stop();
```

Use `autorun(({ onCleanup }) => { ... })` to release resources before each rerun and on disposal. The third argument of a `reaction` effect offers the same `onCleanup` method. By default, `autorun`, `reaction` and `when` created in a model or service stop with their injector. Use `injector.run(() => autorun(...))` to choose an owner or `{ manualCleanup: true }` to manage disposal yourself.

`autorun` and `reaction` return disposers and accept `signal`, `delay`, `scheduler` and `onError`.

Without `onError`, `autorun` logs a synchronous callback error and keeps watching the values read before the error. Production logs only the [link to error 12](https://js2me.github.io/xmob/errors/12.html). An unhandled error in `reaction` stops that subscription. The queue runs other pending reactions before propagating the first failure.

`when` also accepts an effect and returns a disposer, or returns a cancellable promise in the predicate-only form.

For asynchronous writes, use `runInAction` after `await` or wrap a synchronous generator in `flow`. Each resumed step is an action. The returned promise has `cancel()` and cancellation runs the generator's synchronous `finally` block.

## React and Solid

With the xmob Vite plugin, read observables directly in JSX. Each mount of `component(Model, view)` creates a model with live props and its own injector. With [`@inject.model({ injector: root, providers: [Cart] })`](https://github.com/js2me/xmob/blob/main/examples/models/app.tsx), each mount gets its own `Cart`. Omit `injector` to inherit the parent from the enclosing component. The creator of an external root owns its lifetime.

Both frameworks render the model tree during SSR by default. For a constructor that needs the browser, use [`component(Model, view, { fallback: Loader })`](https://github.com/js2me/xmob/blob/main/examples/models/viewport.tsx). The placeholder gets the component props until client mount. With `xmob()`, standalone constructor calls to `fetch`, `setTimeout` and `setInterval` start on client mount and are cancelled with the model. Assigned results and field initializers keep their original timing.

```tsx
import { component } from '@xmob/core';

class Greeting {
  constructor(readonly props: { name: string }) {}
}

export const Hello = component(Greeting, (model) => <h1>Hello {model.props.name}</h1>);
```

Nested JSX functions can [read the nearest model](https://github.com/js2me/xmob/blob/main/docs/models.md#inject-a-parent-model) with `const greeting = inject.get(Greeting)`. The parent owns the instance.

For custom work, define `onMount()` or `onMount(signal: AbortSignal)` on the model. The method can use `inject.get(token)` before the first `await` and can return a cleanup function directly or through a promise. The optional `OnMount` type is exported by `@xmob/core`. See [lifetime and SSR examples](https://github.com/js2me/xmob/blob/main/docs/ssr.md).

The plugin binds `component` and the optional compatibility wrapper `observer` to the current framework. Both require `xmob()` in the consuming build. For headless tests or custom hosts, `createModel(Model, props, options?)` from `@xmob/core/model` returns `{ model, injector, update, destroy }`. Call `update` with the next full props object and `destroy` when finished. Custom renderers can pass `{ deferred: true }` to prepare a detached model and call `injector.activate()` once the view commits. Headless models start immediately by default.

## Dependency injection

Use the same `inject` API from `@xmob/core` or `@xmob/core/di`. Call it in a model field, constructor, synchronous mount hook or `injector.run` callback.

- `inject(Product, { id })` creates a fresh instance with its own injector. The parent releases its subscriptions, queries and nested models automatically.
- `inject.factory(Product)` and `inject.lazy(() => import('./product-form'))` capture the owner for later calls. The lazy factory shares the import and creates an independent model for each call. Use `using form = await this.createForm({ id })` for early cleanup.
- `inject.scoped(Cart)` uses one instance in the current injector. `inject.singleton(Session)` uses one per application root. Create a new root per SSR request.
- `inject.get(token)` looks up the nearest registered dependency. `inject.optional(token)` returns `null` if it is missing. For manual cleanup use `inject.get(Injector).onDestroy(fn)` or `onMount(signal)`.

`inject.token<string>('API_URL')` creates a unique key for a string provider. Declare the key once at module scope. For a key shared across independent bundles, use `inject.token.shared<string>(id)`. See [providers and lifetimes](https://github.com/js2me/xmob/blob/main/docs/di.md) and the [lazy factory example](https://github.com/js2me/xmob/blob/main/examples/models/product-page.ts).

## Diagnostics

Development builds include descriptive errors and support `configure({ enforceActions: 'observed' })` to warn about writes outside actions. Production builds omit those warnings and use [short error codes](https://js2me.github.io/xmob/errors/). Both modes link directly to an explanation, a fix and two AI prompts. For example, [`xmob 3`](https://js2me.github.io/xmob/errors/3.html) identifies a recursive computed getter. Cancellation and timeout messages stay the same.

## Optional APIs

- `@xmob/core/mobx` supplies the store namespace for the Vite plugin’s opt-in `mobx` alias.
- [`@xmob/core/modules`](https://js2me.github.io/xmob/modules.html) connects local plugins, lazy features and microfrontends. Each connection owns its services and subscriptions.

See [scopes and module lifetimes](https://github.com/js2me/xmob/blob/main/docs/scopes.md) and [compatibility](https://github.com/js2me/xmob/blob/main/docs/migration.md).
