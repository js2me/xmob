# React

Use React 18 or 19 with `@xmob/core`, `@xmob/react` and `@xmob/vite-plugin`. The adapter is a dependency of the app. The plugin supplies its imports for you. See [installation](getting-started.md#react).

## Read a store during render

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

The plugin tracks the reads of `length` and the first item while React renders `NextFile`. Clicking the button removes the first file and React shows the next name. This module-level store is shared between all instances in the browser. Use a [per-request owner](ssr.md#per-request-state) for user-specific server data.

## Keep local state

A fresh store inside the body of a React function would be recreated on each render. For per-view state, define a [component model](models.md) at module scope.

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

Changing `key` gives a new file a fresh draft. Omit `key` to reuse the model across file changes. React synchronizes props in place before paint. An actual remount or Fast Refresh can replace the model.

Use [`inject(Draft)` in a nested JSX function](models.md#inject-a-parent-model) to read the enclosing editor’s draft. React updates the child when its observable reads change.

## Explicit tracking

Use [`observer`](api/observer.md) when the plugin cannot recognize a React component. A function returning only text has no JSX return to identify.

```tsx
import { observable, observer } from '@xmob/core';

const count = observable.box(0);
export const FileCount = observer(() => String(count.get()));
```

Ordinary synchronous JSX functions, `memo` and `forwardRef` work with automatic tracking. A callback invoked by a third-party widget after render needs its own tracked component if its output should stay current.

## Strict Mode and server rendering

React can discard a render and retry it. Model construction runs during rendering. Activation happens after commit. Keep browser effects in [managed constructor calls or onMount](ssr.md#choose-when-code-runs). Constructors should tolerate repeated evaluation. See [the live example](examples.md) and [React entry file](../examples/react/main.tsx).
