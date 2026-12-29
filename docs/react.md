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

React can rerender a component when observable values read during render change, even if props stay the same. Reads in an event handler alone don’t create a subscription.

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

Changing `key` remounts `Editor` with a new `Draft`. If only props change, React updates the existing props object before paint. Fast Refresh can also replace the model.

A child can access the nearest `Draft` with [`inject.get(Draft)`](models.md#inject-a-parent-model). Reading `draft.text.get()` in JSX subscribes that child to changes.

## When to wrap a function in observer {#explicit-tracking}

The Vite plugin looks for JSX when it identifies components. `FileCount` returns a string, so mark it explicitly with [`observer`](api/observer.md).

```tsx
import { observable, observer } from '@xmob/core';

const count = observable.box(0);
export const FileCount = observer(() => String(count.get()));
```

The plugin recognizes ordinary synchronous JSX components, including ones wrapped in `memo` or `forwardRef`. If a widget calls your render callback later, put the reactive part in a tracked component of its own.

## Strict Mode and server rendering

React can start a render, discard it and try again. The model constructor may run on each attempt. Its subscriptions start only after React commits the render. Keep browser work in [`onMount` or constructor calls managed by the plugin](ssr.md#choose-when-code-runs).

[Live example](examples.md) · [React entry point](../examples/react/main.tsx)

[Compare MobX 7 and xmob on 10,000 editable rows](examples.md#react-table).
