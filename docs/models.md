# Component models

Use a model when each mounted view should have separate state or a service lifetime. For a shared store, [reading a field directly in JSX](react.md) can be enough. Both React and Solid load their adapter through [the Vite plugin](vite.md).

## One instance per mount

`component(Model, view, options?)` returns a component whose props come from the model's constructor. Define it once at module scope. The view receives the model. In this example each editor keeps its own draft, and switching the title preserves the draft.

```tsx
import { component, makeAutoObservable } from '@xmob/core';

class Editor {
  draft = '';

  constructor(readonly props: { title: string }) {
    makeAutoObservable(this);
  }
}

export const Note = component(Editor, (editor) => (
  <label>
    {editor.props.title}
    <input
      value={editor.draft}
      onInput={(event) => {
        editor.draft = event.currentTarget.value;
      }}
    />
  </label>
));
```

- Pass `<Note title="Review" />` to render a view. Two copies get separate drafts.
- Read `editor.props.title` inside JSX, a getter or an effect to follow changes. Copying a primitive in the constructor takes a snapshot.
- Props are shallow. Replacing a prop is tracked. Mutating a nested plain object only triggers an update if that object is itself observable.
- Keep local edits in model fields. Treat the props object as input from the parent.

## Inject a parent model

A model registers itself in its own injector under its class. A nested model can inject that class. The following toolbar always edits the selection of its enclosing panel, even if two panels appear on the same page.

```tsx
import { component, observable } from '@xmob/core';
import { inject } from '@xmob/core/di';

class Selection {
  files = observable.set<string>();
}

class Toolbar {
  selection = inject(Selection);
  clear = () => this.selection.files.clear();
}

const Clear = component(Toolbar, (bar) => (
  <button disabled={!bar.selection.files.size} onClick={bar.clear}>
    Clear selection
  </button>
));

export const Panel = component(Selection, (selection) => (
  <section>
    <button onClick={() => selection.files.add('index.ts')}>Select index.ts</button>
    <output>{selection.files.size} selected</output>
    <Clear />
  </section>
));
```

Call `inject()` during model construction or another synchronous [injection context](di.md#resolve-dependencies). The view can use the resulting fields directly.

## Component options

| Option      | Purpose                                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `providers` | Register local dependencies lazily. Each mount owns its providers.                                                                   |
| `injector`  | Choose a parent explicitly, for example a request or module injector. The caller owns the parent.                                    |
| `fallback`  | In React, opt into client-only construction for legacy code that needs a browser immediately. Omit this option for full server HTML. |

## Startup and cleanup

Keep the constructor deterministic. During rendering the adapters stage model subscriptions. The browser activates them after mount. For custom browser work, define `onMount(signal)`. It can return a cleanup function. A prop update keeps the same lifetime. Use an [effect](signals.md#restart-work-when-inputs-change) to restart work on an input change.

See the [SSR guide](ssr.md) for automatically managed timers and fetches. See [testing models](testing.md) to drive the same class without a renderer.
