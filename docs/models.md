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
- The parent supplies `title`. The editor owns `draft`, so typing updates a model field.

## Access a parent model with inject.get {#inject-a-parent-model}

Which selection should a **Clear selection** button clear when the page has two panels? Each `Panel` registers its own model under the `Selection` class. With [`xmob()` enabled in Vite](vite.md#tracking-jsx), the nested `Clear` function can call `inject.get(Selection)` to get the closest panel’s model.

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

`Clear` uses the panel’s injector, including its providers and tokens. Hiding the button leaves the selection intact. Get the model while rendering, read its fields in JSX and use the same object in the click handler.

If the child needs its own state or cleanup, give it a `component` of its own. In the child model you can write `selection = inject.get(Selection)` directly in a field initializer. In the [file review example](examples.md#file-review), the counter reads its parent model and each row uses the list’s service.

## Should components share a factory? {#choose-a-factory-lifetime}

An avatar URL depends on the account ID and the image size. The `Images` class builds the URL. An `ImagesFactory` creates an `Images` instance for a given size. The model always asks for the factory with `inject.get(ImagesFactory)`. Where you register it decides whether two avatars get the same factory.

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

Put `ImagesFactory` in `Avatar.providers`. Each `Photo` gets an injector with that registration before any model field runs. The first call to `inject.get(ImagesFactory)` creates the factory.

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

Changing `id` changes the URL. Changing `compact` makes the next read create a new `Images` instance. Until then, reads inside an action or while the [getter has subscribers](computed.md#when-the-cache-is-shared) reuse the cached instance. To keep it between independent reads, [`@computed({ keepAlive: true })`](computed.md#keep-a-result-between-independent-reads) also keeps its input subscriptions active.

The injector manages the factory. It can outlive several `Images` objects. React may call `create()` during hydration and again when it subscribes to the getter. Have `create()` return objects that need no explicit cleanup. Start requests [where you can cancel them](reactions.md#restart-work-when-inputs-change).

### A shared factory {#one-factory-per-root}

Remove `static providers` from `Avatar` and add `@Injectable({ providedIn: 'root' })` to the factory. The fields, getters and JSX stay the same.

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
