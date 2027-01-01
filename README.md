<img src="docs/public/logo.png" align="right" width="156" alt="xmob" />

# xmob

[![npm](https://img.shields.io/npm/v/%40xmob%2Fcore.svg)](https://www.npmjs.com/package/@xmob/core)
[![Build and tests](https://github.com/js2me/xmob/actions/workflows/main.yml/badge.svg?branch=main)](https://github.com/js2me/xmob/actions/workflows/main.yml)

xmob is a **drop-in replacement for MobX** in TypeScript apps that use the [supported APIs](https://js2me.github.io/xmob/migration.html#compatibility-boundary). The full core, including dependency injection, is **[under 8 KB gzipped](#size-and-checks)** and has no runtime dependencies.

The [GitHome migration](https://github.com/js2me/githome/pull/3) changed imports and enabled [Vite aliases](docs/migration.md#mobx-imports) for third-party packages. The business logic stayed the same. [All 1,153 tests and 628 browser checks passed](https://github.com/js2me/githome/actions/runs/52121918402/job/161169275563).

For React and Solid, add `xmob()` to Vite and read observable values directly in JSX. The same component works in both frameworks.

In [Vue 3.5](packages/vue/README.md), read stores directly in templates, `computed`, `watch` getters and `watchEffect`.

[Install](#add-to-a-vite-app) · [Getting started](docs/getting-started.md) · [API reference](docs/api.md) · [React](docs/react.md) · [Solid](docs/solid.md) · [Queries](docs/queries.md) · [Routing](docs/routing.md) · [Modules](docs/modules.md) · [Server rendering](docs/ssr.md) · [Migration](docs/migration.md)

```sh
npm install @xmob/core
```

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

Mutate observable state in place. Assign fields, edit nested objects, push to arrays and use `Map.set` or `Set.add`. Methods on an auto-observable store batch their writes. Use `runInAction` to group updates after an `await`.

The [CLI](packages/core/README.md#command-line) comes with `@xmob/core`. Run `pnpm exec xmob generate component UserCard` to create a React or Solid component with its own view model. For a standalone class, run `pnpm exec xmob generate model Session`.

## A model per component

Each mounted `Panel` has its own `Review` instance. A child can [access the nearest instance](docs/models.md#inject-a-parent-model) without passing it through intermediate components.

```tsx
import { component, inject, makeAutoObservable } from '@xmob/core';

class Review {
  done = 0;

  constructor(readonly props: { title: string }) {
    makeAutoObservable(this);
  }

  advance = () => {
    this.done++;
  };
}

function Next() {
  const review = inject.get(Review);
  return <button onClick={review.advance}>Next</button>;
}

export const Panel = component(Review, (review) => (
  <section>
    <h2>{review.props.title}</h2>
    <output>{review.done}</output>
    <Next />
  </section>
));
```

Updating props preserves the model and its state. Unmounting the component releases the model and its subscriptions.

Set the [parent injector and local providers](docs/models.md#component-options) with [`@inject.model({ injector: root, providers: [Cart] })`](examples/models/app.tsx) above the class. Both fields are optional. The third argument of `component` accepts only `fallback`.

### Creating and sharing models

`inject(Product, { id })` creates a new instance with its own subscriptions. Capture `inject.factory(Product)` to create one later, even after `await`. A [lazy factory](docs/api/inject.md#lazy) also waits to load the class until its first call.

```ts
import { inject } from '@xmob/core';

class ProductPage {
  createForm = inject.lazy(() => import('./product-form'));

  async openForm(id: number) {
    using form = await this.createForm({ id });
    return await form.open();
  }
}
```

Concurrent calls share the import and return independent [`ProductForm` instances](examples/models/product-form.ts). Keep `return await` so `using` disposes of the instance only after `form.open()` settles.

`inject.scoped(Cart)` creates one `Cart` per injector. Descendants can [access the same instance](examples/review.ts) with `inject.get(Cart)` or use `inject.optional(Cart)` to get `null` if no provider exists. `inject.singleton(Session)` creates one `Session` per root injector. Use a separate root for each SSR request.

For a value such as a URL, declare `const API_URL = inject.token<string>('API_URL')` once at module scope. A [provider](docs/api/inject.md#injectiontoken-and-injectable) supplies the string returned by `inject.get(API_URL)`.

When upgrading, change service lookups from `inject(Token)` to `inject.get(Token)` and replace `inject(DestroyRef)` with `inject.get(Injector)`. Upgrade the core, renderer and Vite plugin together.

### Client work and SSR

React and Solid render the full view on the server. With `xmob()`, standalone `fetch`, `setTimeout` and `setInterval` calls in a model constructor start when the view mounts in the browser. Unmounting aborts pending requests and clears timers.

If the constructor needs `window`, use [`component(Model, View, { fallback: Loader })`](examples/models/viewport.tsx). Both frameworks pass the view’s props to `Loader` and create the model after client mount.

```tsx
import { component, inject, makeAutoObservable } from '@xmob/core';

class Status {
  label = 'Ready';
  seconds = 0;

  constructor() {
    makeAutoObservable(this);
    fetch('/api/status')
      .then((response) => response.text())
      .then((text) => {
        this.label = text;
      });
    setInterval(() => this.seconds++, 1000);
  }

  onMount(signal: AbortSignal) {
    window.addEventListener(
      'focus',
      () => {
        this.seconds = 0;
      },
      { signal },
    );
  }
}

function Subcomp() {
  const status = inject.get(Status);
  return (
    <>
      {status.label} · {status.seconds}s
    </>
  );
}

export const Badge = component(Status, () => (
  <output>
    <Subcomp />
  </output>
));
```

Use the optional `onMount()` method for custom clients, browser APIs and calls whose return value you need. It can return a cleanup function. Use [`autorun` with `onCleanup`](docs/reactions.md#restart-work-when-inputs-change) for work that should restart when props change.

The plugin leaves assigned results such as `this.timer = setTimeout(...)`, field initializers and nested callbacks in place. These still run wherever your code calls them. See the [exact rules](packages/vite-plugin/README.md#constructor-calls).

## Try it

Use Node.js 24 and pnpm 10.12.1. Run `corepack enable` to use the pinned pnpm version.

```sh
pnpm install --frozen-lockfile
pnpm dev:react
```

| Run                | Example                                                                        |
| ------------------ | ------------------------------------------------------------------------------ |
| `pnpm dev:react`   | [Mount `FileList` in React](examples/react/main.tsx)                           |
| `pnpm dev:solid`   | [Mount `FileList` in Solid](examples/solid/main.tsx)                           |
| `pnpm dev:modules` | [Connect and disconnect a lazy module](examples/modules/main.ts)               |
| `pnpm example:api` | [Generate a typed API client and run it offline](examples/queries-api/main.ts) |

The React and Solid examples share [the same JSX](examples/file-list.tsx) and [the same models](examples/review.ts).

## Documentation

Use [`/js2me/xmob`](https://context7.com/js2me/xmob) as the library ID in Context7. The [Codex configuration](.codex/config.toml) enables the Context7 MCP server in trusted checkouts. The [indexing configuration](context7.json) selects the English guides, API reference and package READMEs.

Run `pnpm run docs` to open the Docusite guide at `/xmob/`. Links without a language prefix use the first supported language in your browser preferences, with English as the fallback. Links with a language prefix always open that translation.

Choose [English](docs/index.md), [Русский](docs/ru/index.md), [日本語](docs/ja/index.md), [Français](docs/fr/index.md) or [Українська](docs/uk/index.md) from the language menu to override the browser preference on future visits.

Keep translations under `docs/<lang>/` with the same paths and heading IDs as the English pages. The sidebar uses each page’s first heading. The build checks that switching languages preserves section links. All languages use the original English AI prompts and share the generated English changelog.

Edit menu and search labels in [docs/locales.ts](docs/locales.ts), tooltips and screen reader labels in [docs/controls.ts](docs/controls.ts), and the text inside each demo in [examples/locale.ts](examples/locale.ts).

The [examples page](docs/examples.md) includes the React, Solid and lazy module demos with their source code. Run the command again after changing an example to refresh its embedded build.

`pnpm docs:build` checks the TypeScript snippets and builds the site in `docs/.vitepress/dist`. Preview it with `pnpm docs:serve`. Successful [CI builds on main](https://github.com/js2me/xmob/actions/workflows/main.yml?query=branch%3Amain) keep a downloadable `xmob-docs` artifact for seven days. Serve the extracted files under `/xmob/`.

## Add to a Vite app

Keep your framework and its Vite plugin installed. Add the core, the matching adapter and the xmob plugin. For React, run

```sh
npm install @xmob/core @xmob/react
npm install -D @xmob/vite-plugin
```

For Solid, run

```sh
npm install @xmob/core @xmob/solid
npm install -D @xmob/vite-plugin
```

Add `xmob()` to your existing Vite configuration.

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

For [Vue](packages/vue/README.md), install `@xmob/core` and `@xmob/vue` and add `xmob()` alongside `vue()`.

`xmob()` detects `vite-plugin-solid` or `@vitejs/plugin-vue` and otherwise uses React. In Solid, keep reads inside reactive JSX expressions. In React, use `observer` from `@xmob/core` if a component has no recognizable JSX return. See [transform rules](packages/vite-plugin/README.md).

## Entry points

| Import                                                  | Purpose                                                                                                         |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| [`@xmob/core`](packages/core/README.md)                 | Stores, actions, reactions, flows, [dependency injection](docs/di.md) and Vite-bound `component` and `observer` |
| [`@xmob/core/subscribe`](docs/api/autorun.md#subscribe) | Listen to a single observable box or computed value                                                             |
| [`@xmob/core/modules`](docs/modules.md)                 | Cancelable module loading and a child injector per connection                                                   |
| [`@xmob/queries`](docs/queries.md)                      | Reactive queries, pagination, mutations and a shared cache per client                                           |
| [`@xmob/queries-api`](docs/queries-api.md)              | HTTP endpoints and OpenAPI generation with `xmob generate api`                                                  |
| [`@xmob/routing`](docs/routing.md)                      | Typed routes, navigation history, guards and URL query parameters                                               |
| [`@xmob/vite-plugin`](packages/vite-plugin/README.md)   | Framework detection, tracking and optional MobX import aliases                                                  |

Install the [React](packages/react/README.md) or [Solid](packages/solid/README.md) adapter for the plugin to load. Import store and view APIs from `@xmob/core`. Add `@xmob/queries` for shared server data and `@xmob/routing` for navigation as needed. The plugin binds `component` and `observer` per build, so different frameworks can run on the same page.

The packages use tree-shakable ESM. Ordinary stores and automatic JSX tracking exclude the model runtime, the injector and modules. Choosing `component` adds scoped models and DI. See [migrating from MobX and mobx-view-model](docs/migration.md) for compatibility and migration steps.

## Chrome DevTools

Download the versioned ZIP from [GitHub Releases](https://github.com/js2me/xmob/releases?q=chrome-extension) or build the [Chrome extension](packages/chrome-extension/README.md) with `pnpm build:extension`. Load the unpacked folder or `packages/chrome-extension/dist` in Chrome and open **xmob** in DevTools or the side panel. Inspect [component models, stores and DI services](docs/devtools.md), watch fields and trace reactive updates in a development build.

## Error codes

Core errors link to the [error code reference](https://js2me.github.io/xmob/errors/). Each page includes a failing example, a fix and copyable AI prompts for diagnosis or repair. For example, [`xmob 3`](https://js2me.github.io/xmob/errors/3.html) means a computed getter depends on itself.

If an `autorun` callback throws, xmob logs the error and runs the callback again when a dependency read before the failure changes. Production logs only the [link to error 12](https://js2me.github.io/xmob/errors/12.html). Pass `onError` to handle the original exception in either build.

## Development

- [CLI sources](packages/cli/src) live in a private workspace package. Building core compiles them into `packages/core/dist/cli`. The `xmob` binary ships with core.
- `pnpm test:extension` runs the packaged DevTools and side panel in Chromium. Install the browser once with `pnpm --filter @xmob/chrome-extension exec playwright install chromium`.
- `pnpm test:mobx` builds the core, runs the [shared reactivity tests](docs/testing.md#compare-reactivity-with-mobx) on xmob, MobX 6 and MobX 7, and compares 100 generated graphs.
- `pnpm compare:mobx` reports [known differences](docs/testing.md#known-differences) separately, including getter counts and missing updates.
- `pnpm examples:build` runs the API example and builds the React, Solid and module examples.
- `pnpm test:compatibility 18 6` installs packed archives outside the workspace, checks types, builds both views with React 18, Solid and Vite 6, and hydrates the React example under Strict Mode. CI also checks React 19 with Vite 7 and 8.
- Run `pnpm exec changeset` for a package change. See [release and Pages setup](.changeset/README.md).

## Performance

The [45 benchmarks](docs/testing.md#example-results) cover 38 core operations and seven application workloads without DOM rendering. In this run, xmob had a lower median time than both MobX 6.16.1 and MobX 7.1.11 in all 45 cases in Node.js and all 45 in Chrome. Small differences can vary across runs and machines.

| Operation (ns)                                        | Node xmob | Node MobX 6 | Node MobX 7 | Chrome xmob | Chrome MobX 6 | Chrome MobX 7 |
| ----------------------------------------------------- | --------: | ----------: | ----------: | ----------: | ------------: | ------------: |
| Replace 100 array items                               |     1,463 |       3,845 |       2,118 |         762 |         3,325 |         1,778 |
| Recalculate the total and discount for 100 cart items |    13,192 |      23,817 |      23,435 |      11,448 |        17,536 |        17,673 |
| Copy 100 nested records with `toJS`                   |   201,762 |     236,149 |     247,283 |     140,345 |       187,034 |       199,038 |

Run `pnpm bench` to compare production builds of xmob, MobX 6 and MobX 7 in Node.js. Set `CHROME_BIN` to a Chrome executable to run the same workloads in a browser. The [benchmark guide](docs/testing.md#compare-runtime-performance) explains the measurements and their limits.

## Size and checks

`pnpm check` builds the packages, checks types, tests the production examples, verifies bundle contents and size, and checks formatting. `pnpm size` measures ES2022 ESM minified with esbuild and compressed with gzip level 9. The full core measures **7,999 bytes** against a gzip limit of **8 KB (8,000 bytes)**. React and Solid class models using `component`, `makeAutoObservable` and `inject` have a 6,912-byte budget, including automatic fetch and timer handling. The React build that also injects dependencies in child functions has a 7,168-byte budget. The DI exports alone have a 2,048-byte budget, the class store has a 4,608-byte budget and the internal reference box has a 1,024-byte budget.

| Entry                                                           | Minified bytes | Gzip bytes |
| --------------------------------------------------------------- | -------------: | ---------: |
| All 65 `@xmob/core` exports including DI, before UI binding     |         20,960 |      7,999 |
| All 61 `@xmob/core/mobx` exports and `subscribe`                |         18,155 |      7,005 |
| All 65 `@xmob/core` exports and `subscribe`                     |         21,847 |      8,357 |
| `observable`, `computed` and `subscribe`                        |         12,552 |      4,968 |
| `autorun` alone with scope support                              |          2,780 |      1,404 |
| `makeAutoObservable` and `autorun`                              |         11,261 |      4,576 |
| [GitHome](https://github.com/js2me/githome) direct core imports |         13,441 |      5,353 |
| DI exports alone                                                |          4,450 |      2,003 |
| Scoped model including DI                                       |          6,302 |      2,771 |
| React runtime with tracking, model and child DI                 |         11,118 |      4,710 |
| Solid runtime with tracking, model and child DI                 |         10,792 |      4,513 |
| React class model with `makeAutoObservable` and `inject`        |         16,883 |      6,731 |
| Solid class model with `makeAutoObservable` and `inject`        |         16,640 |      6,545 |
| React class model including fetch and timers                    |         17,296 |      6,896 |
| Solid class model including fetch and timers                    |         17,053 |      6,713 |
| React class model with fetch, timers and child DI               |         17,859 |      7,101 |
| Solid class model with fetch, timers and child DI               |         17,538 |      6,901 |

Each row measures a separate import. The optional `@xmob/core/subscribe` entry shares the graph with core. The 8,000-byte check also covers all MobX compatibility exports together with `subscribe`. React, Solid, the build plugin, declarations and any decorator helpers generated for application code are outside these measurements.
