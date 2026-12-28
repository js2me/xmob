# component

`component(Model, view, options?)` defines a React or Solid component. Call it once at module scope. Each mounted copy gets its own model and [injector](create-injector.md).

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

Configure [`xmob()` in Vite](/vite.md) and render `<Button label="Votes" />`. Click twice, then change the label. The count stays at two. Mount a second button and its count starts at zero.

## How the model and view receive data {#parameters-and-result}

- `Model: ModelType<P, M>` is a class. Its constructor receives a props object that xmob updates in place. Read a prop in JSX or in a [computed getter](computed.md) to track changes to that top-level property.
- `view(model)` receives the instance of `M`. The component accepts the same props `P` as the constructor and renders what `view` returns.
- Use `options: ComponentOptions` to supply services or change how the component mounts.

| Option      | Behavior                                                                                                          |
| ----------- | ----------------------------------------------------------------------------------------------------------------- |
| `providers` | Registers local providers after `Model.providers`. The last registration for a token wins until the first lookup. |
| `injector`  | Uses a parent injector you supply. You decide when to destroy it.                                                 |
| `fallback`  | In React, shows a placeholder and waits until client mount to construct the model.                                |

## Mount and unmount {#lifetime}

A child can [request the parent model by class](/models.md#inject-a-parent-model). After mount, xmob calls the optional `onMount(signal)` hook (`OnMount`). Return a cleanup function or a promise that resolves to one. When the component unmounts, xmob aborts the signal and destroys the model’s injector. See [when code runs during SSR](/ssr.md#choose-when-code-runs).

## Related APIs

Without the Vite transform, `component` throws [xmob 1](/errors/1.md). To run a model without JSX, call [`createModel`](create-model.md). To track reads in an existing React component, use [`observer`](observer.md).
