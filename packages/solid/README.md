# @xmob/solid

Bindings for Solid 1.9 and `@xmob/core`. Add `xmob()` next to `solid()` in your Vite configuration. The plugin connects the observable graph to Solid's external source API before JSX modules execute.

```tsx
import { observable } from '@xmob/core';

const state = observable({ name: 'Ada' });

export function Greeting() {
  return (
    <label>
      Hello {state.name}
      <input value={state.name} onInput={(event) => (state.name = event.currentTarget.value)} />
    </label>
  );
}
```

Solid runs a component's setup once. Keep reactive reads inside JSX expressions, `createMemo` or `createEffect`. A plain local variable holding a destructured property is a snapshot.

Without Vite, call `enableObservableTracking()` before creating Solid computations. The call is idempotent per Solid runtime and is skipped during SSR. `disableObservableTracking()` detaches the bridge for that runtime. For a single getter, `obs(() => store.value)` creates an accessor and disposes its subscription with the Solid owner.

## Optional DI

Import `InjectorProvider`, `useInjector`, `useInject` and `createInput` from `@xmob/solid/di`. A provider with `providers` owns a child scope. An explicit `injector` remains caller-owned. `createInput(() => props.id)` provides a stable read-only signal across prop changes.

See the [Solid app](https://github.com/js2me/xmob/tree/main/examples/solid) and [migration guide](https://github.com/js2me/xmob/blob/main/docs/migration.md).
