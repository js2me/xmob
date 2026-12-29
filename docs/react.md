# React

For React 18 or 19, [install](getting-started.md#react) `@xmob/core` and `@xmob/react` in your app and add `@xmob/vite-plugin` to Vite. You write imports from `@xmob/core`. The plugin adds the React adapter imports when it builds your JSX.

## A button that shows the next file {#read-a-store-during-render}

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

`NextFile` reads the length of the list and its first item during render. The plugin tracks both reads. Click the button to remove `index.ts`. Its label changes to `test.ts`. Click again and the disabled button reads **All done**.

The store lives at module level. Two copies of this button share the same list in the browser. On the server, [create a store per request](ssr.md#per-request-state) for data that belongs to a particular user.

## When should a draft reset? {#keep-local-state}

A store created directly in a React function starts over on every render. To keep a draft while the editor rerenders, define a [component model](models.md) outside the function.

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

With `key={file}`, opening a different file mounts a new editor with an empty draft. Remove `key` to keep the text when `file` changes. React updates the model’s existing props object before the browser paints. A remount or Fast Refresh can still replace the model.

A child such as a character counter can get the current editor with [`inject(Draft)`](models.md#inject-a-parent-model). Read `draft.text.get()` in its JSX and React will update the counter as you type.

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

[Try the file list](examples.md) or read its [React entry point](../examples/react/main.tsx).

[Compare MobX 7 and xmob on 10,000 editable rows](examples.md#react-table).
