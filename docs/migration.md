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

For TypeScript, switch direct imports or add the corresponding entries to `compilerOptions.paths` alongside your existing mappings.

```json
{
  "compilerOptions": {
    "paths": {
      "mobx": ["./node_modules/@xmob/core/dist/index.d.ts"],
      "mobx-solid": ["./node_modules/@xmob/solid/dist/index.d.ts"]
    }
  }
}
```

## Replacing a view model

A service can read reactive inputs and inject its parent services. An injector owns one instance for a mounted subtree. Both UI adapters expose `InjectorProvider`, `useInject` and `useInjector` through a separate `/di` entry point.

| Existing responsibility                       | xmob                                                                                               |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `withPropsViewModel` and payload              | `useInput(value)` in React or `createInput(() => props.value)` in Solid, provided as a `Signal<T>` |
| Per-view instance and parent lookup           | A local provider and `inject(ParentService)`                                                       |
| `unmountSignal`                               | `inject(DestroyRef).signal`                                                                        |
| Dispose subscriptions or cancel previous work | `effect(onCleanup => ...)`, `DestroyRef.onDestroy`, `ngOnDestroy`                                  |
| Find a child model by ID from the root        | Move the shared action to a service at the nearest common parent                                   |

Changing the account below updates the URL on the same model instance. For asynchronous data, the [account-switch test](../tests/solid-di.test.ts) demonstrates per-request cancellation and ignoring late results.

```ts
// avatar.ts
import { inject, InjectionToken } from '@xmob/core/di';
import { computed, type Signal } from '@xmob/core/signals';

export const Account = new InjectionToken<Signal<string>>('account');

export class Avatar {
  private account = inject(Account);
  url = computed(() => '/api/avatar/' + encodeURIComponent(this.account()));
}
```

```tsx
// Solid
import { InjectorProvider, createInput, useInject } from '@xmob/solid/di';
import { Account, Avatar } from './avatar';

function Photo() {
  const avatar = useInject(Avatar);
  return <img alt="Account" src={avatar.url() || undefined} />;
}

export function Profile(props: { id: string }) {
  const account = createInput(() => props.id);
  return (
    <InjectorProvider providers={[Avatar, { provide: Account, useValue: account }]}>
      <Photo />
    </InjectorProvider>
  );
}
```

```tsx
// React
import { InjectorProvider, useInput, useInject } from '@xmob/react/di';
import { Account, Avatar } from './avatar';

function Photo() {
  const avatar = useInject(Avatar);
  return <img alt="Account" src={avatar.url() || undefined} />;
}

export function Profile({ id }: { id: string }) {
  const account = useInput(id);
  return (
    <InjectorProvider providers={[Avatar, { provide: Account, useValue: account }]}>
      <Photo />
    </InjectorProvider>
  );
}
```

Providers are fixed for a mount. Use a React `key` or a keyed Solid boundary to start a fresh lifetime. In React the owned scope is created after commit and input changes synchronize in a layout effect. Use `fallback` for the initial render. For server rendering supply an explicit request injector via `injector={scope}` and destroy it when the request finishes. Avoid starting requests during render. For React services, keep constructors pure and start side effects from a committed effect as shown below.

```tsx
import { useEffect } from 'react';
import { useInject } from '@xmob/react/di';
import { effect } from '@xmob/core/signals';
import { Account } from './avatar';

export function AccountTitle() {
  const account = useInject(Account);
  useEffect(() => {
    const ref = effect(() => {
      document.title = account();
    });
    return () => ref.destroy();
  }, [account]);
  return <h1>{account()}</h1>;
}
```

See the [runnable Solid example](../examples/solid) and [service lifetime rules](scopes.md).

## Compatibility boundary

xmob covers the [documented API subset](../packages/core/README.md). Validate third-party packages that use undocumented MobX internals or require a specific MobX class identity.

- `configure` supports `enforceActions` with `never` (default), `observed` or `always` and emits warnings. Development tools, `spy`, `intercept`, `observe`, legacy TypeScript decorators and global scheduler configuration are outside the current surface.
- Use standard `@observable accessor` decorators or explicit annotations. Use `observable.ref` for opaque or cyclic external data. Plain object and collection conversion expects acyclic input. `toJS` preserves back-references added after creation.
- Reactions execute synchronously and track reads before an `await`. Use an action for writes after an asynchronous boundary. Collection iteration can invalidate a whole collection.
- The React plugin targets synchronous function components in JSX files. React classes and arbitrary factories require a different integration. Solid retains its normal ownership and fine-grained evaluation rules.
- The two graphs of MobX and xmob are independent. Keep a reactive chain on one runtime, or bridge it explicitly. The alias option leaves packages such as `mobx-view-model` in place.
