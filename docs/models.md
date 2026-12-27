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
- Read `editor.props.title` inside JSX, a getter or an `autorun` callback to follow changes. Copying a primitive in the constructor takes a snapshot.
- Props are shallow. Replacing a prop is tracked. Mutating a nested plain object only triggers an update if that object is itself observable.
- Keep local edits in model fields. Treat the props object as input from the parent.

## Inject a parent model

Each `component(Model, view)` registers its model under the class. With [`xmob()` in Vite](vite.md#tracking-jsx), call `inject(Model)` directly in a nested JSX function. The button below always clears the selection of its closest panel, even when two panels share the page.

```tsx
import { component, inject, observable } from '@xmob/core';

class Selection {
  files = observable.set<string>();
}

function Clear() {
  const selection = inject(Selection);
  return (
    <button disabled={!selection.files.size} onClick={() => selection.files.clear()}>
      Clear selection
    </button>
  );
}

export const Panel = component(Selection, (selection) => (
  <section>
    <button onClick={() => selection.files.add('index.ts')}>Select index.ts</button>
    <output>{selection.files.size} selected</output>
    <Clear />
  </section>
));
```

The function shares the enclosing injector. It can read the same providers, tokens and `DestroyRef`. Removing only `Clear` leaves the selection alive. Read observable fields in JSX and capture the injected object in event handlers.

For a child with its own state or cleanup, use another `component`. Its model can declare `selection = inject(Selection)` in a field initializer. The [file review example](examples.md#file-review) shows a nested function reading its parent model and rows reading a list's local service.

## Choose a factory lifetime

An avatar needs an image URL for the current account and a size that follows the layout. Register the factory in the model or at the root. Either way, the model can call `inject(ImagesFactory)` in a field initializer.

```ts
// images.ts
export class Images {
  constructor(
    private api: string,
    private size: number,
  ) {}

  avatar(id: string) {
    return `${this.api}/avatar/${encodeURIComponent(id)}?size=${this.size}`;
  }
}
```

### One factory per mount

Declare `static providers` on the model. Each `Photo` gets its own injector before the model's fields initialize. The list describes how to create dependencies. The injector creates each service on first use.

```tsx
import { component, computed, inject } from '@xmob/core';
import { Images } from './images';

class ImagesFactory {
  create(size: number) {
    return new Images('/api', size);
  }
}

type Props = { id: string; compact: boolean };

class Avatar {
  static providers = [ImagesFactory];

  private factory = inject(ImagesFactory);

  constructor(readonly props: Props) {}

  @computed
  get images() {
    return this.factory.create(this.props.compact ? 64 : 128);
  }

  get url() {
    return this.images.avatar(this.props.id);
  }
}

export const Photo = component(Avatar, (avatar) => <img alt="Account" src={avatar.url} />);
```

A descendant can call `inject(ImagesFactory)` to get the same factory. To use the current image settings, capture `const avatar = inject(Avatar)` and read `avatar.images` inside JSX.

Repeated reads of `this.images` return the same `Images` instance within an action or while the [getter is observed](computed.md#when-the-cache-is-shared). Changing `id` only changes the URL. Changing `compact` creates a new `Images` on the next read. For independent reads without subscribers, [use `@computed({ keepAlive: true })`](computed.md#keep-a-result-between-independent-reads) if you want to retain the object and its input subscriptions.

The injector owns the factory. React can call `create()` during hydration and again when it subscribes to the getter. Keep the returned objects safe to discard and start requests in [client work with cleanup](reactions.md#restart-work-when-inputs-change).

### One factory per root

To share the factory, remove `static providers` from `Avatar` and decorate the factory instead. Keep the same model fields, getters and view.

```ts
import { Injectable } from '@xmob/core';
import { Images } from './images';

@Injectable({ providedIn: 'root' })
class ImagesFactory {
  create(size: number) {
    return new Images('/api', size);
  }
}
```

Models with the same root injector share one instance. Independent top-level components each start a root unless you pass a common `injector` or render them under a common model. On the server, [create a root per request](ssr.md#per-request-state). A local registration overrides the root default for that subtree.

## Component options

| Option      | Purpose                                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `providers` | Add [providers](di.md#register-providers) or override matching tokens from the model's static list.                                  |
| `injector`  | Choose a parent explicitly, for example a request or module injector. The caller owns the parent.                                    |
| `fallback`  | In React, opt into client-only construction for legacy code that needs a browser immediately. Omit this option for full server HTML. |

## Startup and cleanup

Keep the constructor deterministic. During rendering the adapters stage model subscriptions. The browser activates them after mount. For custom browser work, define `onMount(signal)`. It can return a cleanup function. A prop update keeps the same lifetime. Use [`autorun` with cleanup](reactions.md#restart-work-when-inputs-change) to restart work on an input change.

See the [SSR guide](ssr.md) for automatically managed timers and fetches. See [testing models](testing.md) to drive the same class without a renderer.
