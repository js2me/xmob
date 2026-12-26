# xmob

MobX-style mutable stores for TypeScript, React and Solid. The core weighs **5.79 KiB gzip** and has no runtime dependencies. Add `xmob()` to Vite and read observable values directly in JSX. The same component works in both frameworks.

```tsx
import { makeAutoObservable } from '@xmob/core';

class Counter {
  count = 0;

  constructor() {
    makeAutoObservable(this);
  }

  increment() {
    this.count++;
  }
}

const counter = new Counter();

export function CounterButton() {
  return <button onClick={() => counter.increment()}>{counter.count}</button>;
}
```

Mutate observable state in place. Assign fields, edit nested objects, push to arrays and use `Map.set` or `Set.add`. Methods on an auto-observable store batch their writes. Use `runInAction` to group updates after an `await`. Signals are optional.

## A model per component

Use `component` when a view needs its own instance. Keep dependencies in the model. The view receives a ready instance and returns JSX.

```tsx
import { component, makeAutoObservable } from '@xmob/core';
import { inject } from '@xmob/core/di';

class Review {
  done = 0;

  constructor(readonly props: { title: string }) {
    makeAutoObservable(this);
  }

  advance = () => {
    this.done++;
  };
}

class Toolbar {
  review = inject(Review);
}

const Next = component(Toolbar, ({ review }) => <button onClick={review.advance}>Next</button>);

export const Panel = component(Review, (review) => (
  <section>
    <h2>{review.props.title}</h2>
    <output>{review.done}</output>
    <Next />
  </section>
));
```

Each `<Panel title="Files" />` gets its own model. Props update in place. Nested models can inject their ancestors. Unmounting releases the scope and its effects.

React renders the full view on the server and on the first client render. Keep constructors deterministic and put subscriptions or requests in [scoped effects](docs/scopes.md#react-server-rendering). React starts them when the view mounts. For SSR, give each request its own stores and pass the same initial data to the client.

## Try it

Use Node 22.13+ and pnpm 10.12.1.

```sh
pnpm install --frozen-lockfile
pnpm dev:react
```

| Run                | Example                                                         |
| ------------------ | --------------------------------------------------------------- |
| `pnpm dev:react`   | [File review mounted in React](examples/react/main.tsx)         |
| `pnpm dev:solid`   | [File review mounted in Solid](examples/solid/main.tsx)         |
| `pnpm dev:modules` | [Connect and disconnect a lazy panel](examples/modules/main.ts) |

The React and Solid examples share [the same JSX](examples/file-list.tsx) and [the same models](examples/review.ts).

## Add to a Vite app

The packages are built from this workspace. To try them before publication, run the following from the xmob checkout.

```sh
pnpm build
pnpm -r pack --pack-destination "$PWD/packs"
```

In the app, install the local archives for the core, your adapter and the plugin. For a sibling React app, use

```sh
pnpm add ../xmob/packs/xmob-core-*.tgz ../xmob/packs/xmob-react-*.tgz
pnpm add -D ../xmob/packs/xmob-vite-plugin-*.tgz
```

Use `xmob-solid-*.tgz` for Solid. Keep the framework and its usual Vite plugin installed.

```ts
// vite.config.ts for React
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), react()] });
```

```ts
// vite.config.ts for Solid
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), solid()] });
```

`xmob()` detects `vite-plugin-solid` and otherwise uses React. It tracks application `.tsx` and `.jsx` files. In Solid, keep reads inside reactive JSX expressions. In React, use `observer` from `@xmob/core` if a component has no recognizable JSX return. See [transform rules](packages/vite-plugin/README.md).

## Entry points

| Import                                                 | Purpose                                                                                                    |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| [`@xmob/core`](packages/core/README.md)                | Objects, collections, actions, computed values, reactions, flows and Vite-bound `component` and `observer` |
| [`@xmob/core/di`](docs/scopes.md#dependency-injection) | Hierarchical injectors, providers and `DestroyRef`                                                         |
| [`@xmob/core/signals`](docs/scopes.md#signals)         | Callable `signal`, `computed`, `effect`, `batch` and `untracked`                                           |
| [`@xmob/core/modules`](docs/scopes.md#microfrontends)  | Cancelable module loading and a child injector per connection                                              |
| [`@xmob/vite-plugin`](packages/vite-plugin/README.md)  | Framework detection, tracking and optional MobX import aliases                                             |

Install the [React](packages/react/README.md) or [Solid](packages/solid/README.md) adapter for the plugin to load. Application code imports xmob features only from the core package. The plugin binds `component` and `observer` per build, so different frameworks can run on the same page.

The packages use tree-shakable ESM. Ordinary stores and automatic JSX tracking exclude the model runtime, DI, modules and signals. Choosing `component` adds scoped models and DI. See [migrating from MobX and mobx-view-model](docs/migration.md) for compatibility and migration steps.

## Size and checks

`pnpm check` builds the packages, checks types, tests the production examples, verifies bundle contents and size, and checks formatting. `pnpm size` measures ES2022 ESM minified with esbuild and compressed with gzip level 9. The 6,144-byte gzip budget applies separately to the full core and to a class model using `component`, `makeAutoObservable` and `inject` on each framework.

| Entry                                                           | Minified bytes | Gzip bytes |
| --------------------------------------------------------------- | -------------: | ---------: |
| All `@xmob/core` exports before Vite binds the UI               |         17,395 |      5,932 |
| `makeAutoObservable` and `autorun`                              |         11,209 |      3,971 |
| [GitHome](https://github.com/js2me/githome) direct core imports |         13,489 |      4,683 |
| `signal` alone                                                  |          1,755 |        834 |
| Scoped model including DI                                       |          6,800 |      2,555 |
| React `component` with tracking, model and DI                   |          9,741 |      3,630 |
| Solid `component` with tracking, model and DI                   |          8,994 |      3,327 |
| React class model with `makeAutoObservable` and `inject`        |         16,640 |      5,746 |
| Solid class model with `makeAutoObservable` and `inject`        |         15,892 |      5,444 |

Each row measures a separate import. Shared code counts once in an app. React, Solid, the build plugin, declarations and any decorator helpers generated for application code are outside these measurements.
