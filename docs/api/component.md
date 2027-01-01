# component

`component(Model, view, options?)` returns a React or Solid component. Each time the component mounts, xmob creates a model and an [injector](create-injector.md) for it. On unmount, xmob [stops subscriptions and releases local services automatically](/di.md#release-services).

Enable [`xmob()` in Vite](/vite.md) and define the component once at module scope.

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

Each `Button` has its own counter. Changing `label` updates the text and preserves `count`. Remounting the button resets the counter to zero.

## How the model and view receive data {#parameters-and-result}

- `Model` is a class of type `ModelType<P, M>`. Its constructor receives a props object of type `P`. When the parent passes new props, xmob updates that object in place.
- `view(model)` receives the instance of `M`. The component accepts the same props `P` as the constructor and renders what `view` returns.
- The optional third argument, `ComponentOptions<P>`, accepts `injector` (parent injector), `providers` (local providers registered before model initialization), and `fallback` (a client-mount placeholder). See [configuring the model scope](/models.md#component-options).

Read props in JSX or in a [computed getter](computed.md) to track changes to each prop. To track fields inside a nested object, make that object observable.

A child can [request the parent model by class](/models.md#inject-a-parent-model).

## A placeholder until client mount {#fallback}

By default the model constructor also runs on the server. If it reads `window`, pass `{ fallback: Loader }`. React and Solid render `Loader` on the server and during hydration, then construct the model after client mount.

<<< ../../examples/models/viewport.tsx

With `<Viewport id={42} />`, `Loader` receives the same `id` and displays `#42…`. After mount, `Viewport` shows the number and the window width in pixels. TypeScript infers the props from the `ViewportModel` constructor.

Both frameworks accept a string or a function such as `fallback: () => <Loader id={0} />`. Use `fallback: null` to leave the space empty. React also accepts JSX such as `fallback: <Loader id={0} />`.

## The onMount model method {#lifetime}

Add an `onMount` method to your model to start a timer, open a connection or listen for browser events. xmob calls it once when the component mounts. Prop updates don’t run it again. It never runs on the server or for a discarded render.

Here `onMount` starts a timer that increments the counter every second. When the component unmounts, xmob calls the function returned by `onMount` to stop the timer.

```tsx
import { component, observable, type OnMount } from '@xmob/core';

class Timer implements OnMount {
  ticks = observable.box(0);

  onMount() {
    const id = setInterval(() => this.ticks.set(this.ticks.get() + 1), 1000);
    return () => clearInterval(id);
  }
}

export const TickCount = component(Timer, (timer) => <output>{timer.ticks.get()}</output>);
```

The optional `implements OnMount` declaration lets TypeScript check the method against the `OnMount` interface from `@xmob/core`.

```ts
interface OnMount {
  onMount(signal: AbortSignal): void | (() => void) | Promise<void | (() => void)>;
}
```

- **Argument.** xmob passes the model injector’s abort signal. On unmount, xmob aborts the signal before calling the cleanup function. Pass `signal` to `fetch` or [`addEventListener`](/ssr.md#custom-startup-with-onmount). If you don’t need it, declare `onMount()` as in the timer example.
- **Return value.** Return a cleanup function or nothing. An async method can return a promise of either. If the component has already unmounted when the promise resolves, xmob calls the cleanup function immediately.
- **Dependencies.** Look up services with [`inject.get`](inject.md#injection-context) before the first `await`. After `await`, check `signal.aborted` before updating the model.

When you use [`createModel`](create-model.md#parameters) without a component, xmob calls `onMount` immediately by default. Set `deferred: true` to wait for [model activation](/testing.md#test-preparation-and-activation).

## Related APIs

Without the Vite transform, `component` throws [xmob 1](/errors/1.md). To run a model without JSX, call [`createModel`](create-model.md). To track reads in an existing React component, use [`observer`](observer.md).
