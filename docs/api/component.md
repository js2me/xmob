# component

`component(Model, view, options?)` creates a React or Solid component. Each mount owns one model and an [injector](create-injector.md). Define the component once at module scope.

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

With [`xmob()` in Vite](/vite.md), render `<Button label="Votes" />`. A new label updates the existing instance. A new mount starts at zero.

## Parameters and result

- `Model: ModelType<P, M>` is a class whose constructor receives the live props object. Track top-level replacements by reading the prop in JSX or a [computed getter](computed.md).
- `view(model)` receives an instance of `M`. The returned component takes the constructor's props `P` and renders the view's result.
- `options: ComponentOptions` controls the model's scope and rendering.

| Option      | Behavior                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------ |
| `providers` | Add local providers after `Model.providers`. The last registration for a token wins before resolution. |
| `injector`  | Set an explicit parent. The caller owns the parent.                                                    |
| `fallback`  | In React, render a placeholder until client mount and delay model construction.                        |

## Lifetime

A descendant can [inject the model](/models.md#inject-a-parent-model) by class. The optional `OnMount` hook, `onMount(signal)`, starts after mount. It can return a cleanup function directly or via a promise. Unmount aborts the signal and destroys the model's scope. See [server rendering](/ssr.md#choose-when-code-runs).

## Related APIs

Calling `component` without the Vite transform throws [xmob 1](/errors/1.md). To run the model without JSX, use [`createModel`](create-model.md). To track an existing React view, see [`observer`](observer.md).
