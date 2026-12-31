# component

`component(Model, view)` defines a React or Solid component. Call it once at module scope. Each mounted copy gets its own model and [injector](create-injector.md).

```tsx
import { component, observable } from '@xmob/core';

class Counter {
  count = observable.box(0);

  constructor(readonly props: { label: string }) {}
}

export const Button = component(Counter, ({ props, count }) => (
  <button onClick={() => count.set(count.get() + 1)}>
    {props.label} {count.get()}
  </button>
));
```

With [`xmob()` configured in Vite](/vite.md), updating props preserves the model instance. Remounting creates a new one.

## How the model and view receive data {#parameters-and-result}

- `Model: ModelType<P, M>` is a class. Its constructor receives a props object that xmob updates in place. Read a prop in JSX or in a [computed getter](computed.md) to track changes to that top-level property.
- `view(model)` receives the instance of `M`. The component accepts the same props `P` as the constructor and renders what `view` returns.
- The optional third argument, `ComponentOptions<P>`, accepts `injector` (parent injector), `providers` (local providers registered before model initialization), and `fallback` (a client-mount placeholder). See [configuring the model scope](/models.md#component-options).

## A placeholder until client mount {#fallback}

By default the model constructor also runs on the server. If it reads `window`, pass `{ fallback: Loader }`. React and Solid render `Loader` on the server and during hydration, then construct the model after client mount.

<<< ../../examples/models/viewport.tsx

With `<Viewport id={42} />`, `Loader` receives `id={42}`. TypeScript infers its props from the `ViewportModel` constructor. The renderer unmounts the placeholder when the view takes its place.

Both frameworks support `fallback: () => <Loader id={0} />`, a string, or `null` for an empty placeholder. React also accepts a JSX element such as `fallback: <Loader id={0} />`.

## Mount and unmount {#lifetime}

A child can [request the parent model by class](/models.md#inject-a-parent-model). After mount, xmob calls the optional `onMount(signal)` hook (`OnMount`). Return a cleanup function or a promise that resolves to one. When the component unmounts, xmob aborts the signal and destroys the model’s injector. See [when code runs during SSR](/ssr.md#choose-when-code-runs).

## Related APIs

Without the Vite transform, `component` throws [xmob 1](/errors/1.md). To run a model without JSX, call [`createModel`](create-model.md). To track reads in an existing React component, use [`observer`](observer.md).
