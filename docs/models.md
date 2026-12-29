# Component models

A notes app can have several editors open at once. Each editor needs a draft of its own, but they can all read the same user profile. Keep the draft in a component model. For the shared profile, you can [read a store directly in JSX](react.md). Both React and Solid use [the Vite plugin](vite.md) to load their adapters.

## A draft for each editor {#one-instance-per-mount}

Define `component(Model, view, options?)` once at module level. The model constructor determines which props the component accepts. The function that renders the JSX receives the model instance.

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

Render `<Note title="Review" />` twice. Type in the first editor and the second stays empty. If the parent changes the first editor’s title, the label changes and the draft survives.

- Read `editor.props.title` in JSX, a getter or an `autorun` callback to see later changes. A string copied in the constructor keeps its original value.
- Props are shallow. xmob tracks replacing a prop. For changes inside a nested object to trigger an update, the object itself must be observable.

## Access a parent model with inject.get {#inject-a-parent-model}

When two panels have a **Clear selection** button, each button should affect only its own panel. With [`xmob()` enabled in Vite](vite.md#tracking-jsx), a child can look up the closest panel without passing its model through every intermediate component.

```tsx
import { component, inject, observable } from '@xmob/core';

class Selection {
  files = observable.set<string>();
}

function Clear() {
  const selection = inject.get(Selection);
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

Hiding the button leaves the selection intact. Get the model during render so the click handler can use it later, outside the injection context.

If the child needs its own state or cleanup, give it a `component` of its own. In the child model you can write `selection = inject.get(Selection)` directly in a field initializer. In the [file review example](examples.md#file-review), the counter reads its parent model and each row uses the list’s service.

## Should components share a factory? {#choose-a-factory-lifetime}

Avatars can have different sizes even when they share a factory. Choose where to register the factory based on whether it holds state specific to one avatar.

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

### A factory for each avatar {#one-factory-per-mount}

Use a local provider if each avatar should have its own cache or configuration. The provider is available before model fields initialize.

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

  private factory = inject.get(ImagesFactory);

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

A child can use `inject.get(ImagesFactory)` to build images of any size. To reuse the avatar’s current size, get `const avatar = inject.get(Avatar)` and read `avatar.images` in JSX.

Separate size from account ID so switching accounts can reuse the same image settings. The getter [caches the result](computed.md#when-the-cache-is-shared) during an action or while it has subscribers. [`keepAlive`](computed.md#keep-a-result-between-independent-reads) extends that cache across independent reads and keeps the input subscriptions alive too.

React can evaluate a getter more than once during hydration. Keep resources that require cleanup out of the getter. Start requests [where you can cancel them](reactions.md#restart-work-when-inputs-change).

### A shared factory {#one-factory-per-root}

A stateless factory can serve the entire app. Remove `static providers` from `Avatar` so the local registration won’t hide the shared one.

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

Models share a factory if they have the same root injector. Two top-level components normally have separate roots. To share one, pass the same `injector` to both or render them under a common model. A local provider takes precedence for its part of the tree. On the server, [give each request its own root](ssr.md#per-request-state).

## Component options

| Option      | What to pass                                                                                                                                              |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `providers` | Extra [providers](di.md#register-providers). A matching token overrides the model’s static registration.                                                  |
| `injector`  | An existing parent injector, such as the one for a request or module. Its creator remains responsible for destroying it.                                  |
| `fallback`  | In React, content to show while a model that requires the browser waits for client-side construction. Omit it to render the full component on the server. |

## When to start and stop subscriptions {#startup-and-cleanup}

React and Solid can construct models while rendering. Keep the constructor safe to run more than once. Subscriptions set up there start when the component mounts in the browser. For other browser APIs, implement `onMount(signal)` and return a cleanup function.

Changing a prop keeps the model. If a resource depends on that prop, use [`autorun` with cleanup](reactions.md#restart-work-when-inputs-change) to restart just that work.

The [SSR guide](ssr.md) covers timers and `fetch` calls that xmob manages for you. You can also [test the model](testing.md) without rendering any JSX.
