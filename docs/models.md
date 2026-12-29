# Component models

Keep local state in a component model. Multiple components can [read a shared store directly in JSX](react.md). The [Vite plugin](vite.md) loads the React or Solid adapter.

## One instance per mount {#one-instance-per-mount}

Define `component(Model, view)` once at module level. The model constructor determines which props the component accepts. The function that renders the JSX receives the model instance.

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

Each mounted `Note` gets its own `Editor`. Updating props preserves the instance and its fields.

- Read `editor.props.title` in JSX, a getter or an `autorun` callback to see later changes. A string copied in the constructor keeps its original value.
- Props are shallow. xmob tracks replacing a prop. For changes inside a nested object to trigger an update, the object itself must be observable.

## Access a parent model with inject.get {#inject-a-parent-model}

With [`xmob()` enabled in Vite](vite.md#tracking-jsx), `inject.get(Selection)` in `Clear` returns the model of the nearest `Panel`. Intermediate components need no extra props.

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

Unmounting `Clear` leaves `Selection` intact. Resolve the model during render because event handlers run outside the injection context.

If a child needs its own state or subscriptions, define it with `component`. Its model can [resolve dependencies in field initializers](examples.md#file-review).

## Factory lifetime {#choose-a-factory-lifetime}

Different calls to the same factory can take different arguments. Use separate factories when the instances need independent caches or configuration.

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

### One factory per component {#one-factory-per-mount}

A provider in `Avatar.providers` makes a local `ImagesFactory` available before model fields initialize.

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

A child can request the factory with `inject.get(ImagesFactory)` or reuse the parent’s result with `inject.get(Avatar).images`.

Changing `props.id` leaves the [cached result](computed.md#when-the-cache-is-shared) of `images` valid. Only `props.compact` affects it. [`keepAlive`](computed.md#keep-a-result-between-independent-reads) retains the result and its subscriptions between independent reads.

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

Two top-level components have separate root injectors by default. To share one `ImagesFactory` instance, set `static injector = root` on both models or render them under a common model.

## Parent injector and local providers {#component-options}

`static injector` takes precedence over the surrounding component’s injector. Each model instance gets a child injector with its `static providers` registered before field initialization.

```tsx
import { component, createInjector, inject } from '@xmob/core';

const API_URL = inject.token<string>('API_URL');
export const root = createInjector([{ provide: API_URL, useValue: '/api' }]);

class Cart {}
class Session {}

class AppModel {
  static injector = root;
  static providers = [Cart];

  url = inject.get(API_URL);
  cart = inject.get(Cart);
  session = inject.singleton(Session);
}

export const App = component(AppModel, (app) => <span>{app.url}</span>);
```

Two mounted copies of `App` have separate `Cart` instances and share a single `Session`. Unmounting one `App` releases its `Cart`. The `root` injector and `Session` remain available until you call `root.destroy()`.

For [SSR](ssr.md#per-request-state), declare the root model and injector inside the request handler.

## When to start and stop subscriptions {#startup-and-cleanup}

React and Solid can construct models while rendering. Keep the constructor safe to run more than once. Subscriptions set up there start when the component mounts in the browser. For other browser APIs, implement `onMount(signal)` and return a cleanup function.

Changing a prop keeps the model. If a resource depends on that prop, use [`autorun` with cleanup](reactions.md#restart-work-when-inputs-change) to restart just that work.

The [SSR guide](ssr.md) covers timers and `fetch` calls that xmob manages for you. You can also [test the model](testing.md) without rendering any JSX.
