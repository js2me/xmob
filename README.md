# xmob

Small observable stores for TypeScript, React and Solid. **5.54 KiB gzip** for the full core, with no runtime dependencies. Read observable values directly in JSX. The Vite plugin adds tracking.

```tsx
import { makeAutoObservable } from '@xmob/core';

class Counter {
  count = 0;

  constructor() {
    makeAutoObservable(this);
  }

  get doubled() {
    return this.count * 2;
  }

  increment() {
    this.count++;
  }
}

const counter = new Counter();

export function CounterButton() {
  return <button onClick={() => counter.increment()}>{counter.doubled}</button>;
}
```

This component works in React and Solid. For server rendering, create stores per request.

## Try it

Use Node 22.13+ and pnpm 10.12.1.

```sh
pnpm install --frozen-lockfile
pnpm dev:react
```

| Run                | Example                                                         |
| ------------------ | --------------------------------------------------------------- |
| `pnpm dev:react`   | [Observable class and React state](examples/react/main.tsx)     |
| `pnpm dev:solid`   | [Injected model with reactive inputs](examples/solid/main.tsx)  |
| `pnpm dev:modules` | [Connect and disconnect a lazy panel](examples/modules/main.ts) |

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

`xmob()` detects `vite-plugin-solid` and otherwise uses React. It handles application `.tsx` and `.jsx` files. React function components need a recognizable render expression or component reference. For other cases use `observer` from `@xmob/react`. In Solid, keep reactive reads in JSX, memos or effects. See [transform rules and import aliases](packages/vite-plugin/README.md).

## Entry points

| Import                                                     | Purpose                                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [`@xmob/core`](packages/core/README.md)                    | MobX-style objects, collections, actions, computed values, reactions and flows |
| [`@xmob/react`](packages/react/README.md)                  | React 18 and 19, `observer`, `Observer`, `useObserver`, `useLocalObservable`   |
| [`@xmob/solid`](packages/solid/README.md)                  | Solid 1.9 external source integration and `obs`                                |
| [`@xmob/vite-plugin`](packages/vite-plugin/README.md)      | Build-time tracking and optional exact MobX import aliases                     |
| [`@xmob/core/signals`](docs/scopes.md)                     | Callable `signal`, `computed`, `effect`, `batch`, `untracked`                  |
| [`@xmob/core/di`](docs/scopes.md)                          | Hierarchical injectors, provider lifetimes and `DestroyRef`                    |
| [`@xmob/react/di` and `@xmob/solid/di`](docs/migration.md) | Model scopes and reactive inputs from props                                    |
| [`@xmob/core/modules`](docs/scopes.md#microfrontends)      | Cancelable module loading with a child injector per connection                 |

The core import excludes DI, signals and modules. All entry points use ESM and support tree shaking. See [migrating from MobX and mobx-view-model](docs/migration.md) for compatibility limits and an incremental approach.

## Size and checks

`pnpm check` builds declarations and JavaScript, checks example and test types, runs the tests, verifies bundle contents and size, and checks formatting. `pnpm size` reports minified ES2022 ESM built with esbuild and gzip level 9. The full core fails the check above 6,144 gzip bytes.

| Entry                                                           | Minified bytes | Gzip bytes |
| --------------------------------------------------------------- | -------------: | ---------: |
| All `@xmob/core` exports                                        |         16,618 |      5,676 |
| `makeAutoObservable` and `autorun`                              |         10,612 |      3,796 |
| [GitHome](https://github.com/js2me/githome) direct core imports |         12,885 |      4,503 |
| `signal` alone                                                  |          1,631 |        796 |
| React adapter excluding peers                                   |          1,572 |        750 |
| Solid adapter excluding peers                                   |            955 |        531 |

Sizes describe individual entry points. An app shares the underlying graph across imports. The framework, Vite plugin, TypeScript declarations and decorator helpers emitted for app code are outside the core budget.
