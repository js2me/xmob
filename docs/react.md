# React

For React 18 or 19, [install](getting-started.md#react) `@xmob/core` and `@xmob/react` in your app and add `@xmob/vite-plugin` to Vite. You write imports from `@xmob/core`. The plugin adds the React adapter imports when it builds your JSX.

## Tracking reads during render {#read-a-store-during-render}

```tsx
import { observable } from '@xmob/core';

const review = observable({ files: ['index.ts', 'test.ts'] });

export function NextFile() {
  return (
    <button disabled={!review.files.length} onClick={() => review.files.shift()}>
      {review.files[0] ?? 'All done'}
    </button>
  );
}
```

The button starts at `index.ts`. One click calls `shift()`, removes the first file and changes the label to `test.ts`. A second click disables the button and shows `All done`.

React tracks `review.files[0]` and `review.files.length` during render, even when props stay the same. Reading a field only in an event handler creates no subscription.

All instances of `NextFile` share the module-level store in the browser. For SSR, [create a separate store per request](ssr.md#per-request-state).

## Model lifetime and the React key {#keep-local-state}

Creating a store in the function body gives you a new instance on every render. Define a [component model](models.md) at module level to preserve local state across renders.

```tsx
import { component, observable } from '@xmob/core';

class Draft {
  text = observable.box('');
  constructor(readonly props: { file: string }) {}
}

const Editor = component(Draft, (draft) => (
  <label>
    {draft.props.file}
    <input value={draft.text.get()} onChange={(e) => draft.text.set(e.currentTarget.value)} />
  </label>
));

export function Review({ file }: { file: string }) {
  return <Editor key={file} file={file} />;
}
```

As long as `key` stays the same, `Editor` keeps the same `Draft` and the text you typed. xmob updates `draft.props` in place before the browser paints. Changing `key` remounts `Editor` with a fresh model. Fast Refresh can also replace the model.

A child can access the nearest `Draft` with [`inject.get(Draft)`](models.md#inject-a-parent-model). Reading `draft.text.get()` in JSX subscribes that child to changes.

## When to wrap a function in observer {#explicit-tracking}

The Vite plugin looks for JSX when it identifies components. `FileCount` returns a string, so mark it explicitly with [`observer`](api/observer.md).

```tsx
import { observable, observer } from '@xmob/core';

const count = observable.box(0);
export const FileCount = observer(() => String(count.get()));
```

React now calls `FileCount` again when `count` changes. The plugin recognizes ordinary synchronous JSX components, including ones wrapped in `memo` or `forwardRef`. If a widget calls your render callback later, put the reactive part in a tracked component of its own.

## Strict Mode and server rendering

React can start a render, discard it and try again. The model constructor may run on each attempt. Its subscriptions start only after React commits the render. Start browser work in [`onMount`](api/component.md#lifetime) or use [requests and timers managed by the plugin](ssr.md#automatic-requests-and-timers).

[Live example](examples.md) · [React entry point](../examples/react/main.tsx)

[Compare MobX 7 and xmob on 10,000 editable rows](examples.md#react-table).
