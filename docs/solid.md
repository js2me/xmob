# Solid

Use Solid 1.9 with `@xmob/core`, `@xmob/solid` and `@xmob/vite-plugin`. [Install the adapter](getting-started.md#solid) and keep `vite-plugin-solid` in the Vite configuration. The plugin enables observable tracking before JSX modules run.

## Keep reads inside reactive expressions

```tsx
import { observable } from '@xmob/core';

export function FileCount() {
  const files = observable.array(['index.ts']);
  return <button onClick={() => files.push('test.ts')}>{files.length} files</button>;
}
```

Solid runs the setup code once per owner. In this example the array belongs to that instance. Reading `files.length` inside JSX makes the label reactive. Assigning `const total = files.length` during setup would store a snapshot. A function such as `const total = () => files.length` keeps the read inside the caller's computation.

`obs` is deprecated and remains available for `mobx-solid` compatibility. With `xmob()`, read observables directly in JSX or use [`createMemo`](#combine-solid-signals-with-xmob) to cache a derived value. Without the plugin, call `enableObservableTracking()` from `@xmob/solid` before creating reactive computations.

## Combine Solid signals with xmob

```tsx
import { observable } from '@xmob/core';
import { createMemo, createSignal } from 'solid-js';

export function FileSearch() {
  const files = observable.array(['index.ts', 'test.ts']);
  const [query, setQuery] = createSignal('');
  const matches = createMemo(() => files.filter((file) => file.includes(query())));

  return (
    <section>
      <input aria-label="Filter" onInput={(event) => setQuery(event.currentTarget.value)} />
      <button onClick={() => files.push('model.ts')}>Add model</button>
      <output>{matches().join(', ')}</output>
    </section>
  );
}
```

The Solid memo tracks both sources. Keep mixed computations in Solid when they depend on a native Solid signal. An xmob-only reaction cannot subscribe to arbitrary Solid signals by itself.

## Component lifetime

A [component model](models.md) follows its Solid owner. Props update in place. Call [`const model = inject(Model)`](models.md#inject-a-parent-model) in a nested function and read its fields inside JSX. To start a new lifetime when an ID changes, use a keyed Solid boundary such as `<Show keyed when={id()}>` with a function child.

## Hydrate server HTML

Use a Solid SSR build on the server and a hydratable Solid client build in the browser. Keep the initial props identical on both sides. Use your Solid framework's normal hydration bootstrap.

```tsx
import { component } from '@xmob/core';
import { hydrate, renderToString } from 'solid-js/web';

class Header {
  constructor(readonly props: { project: string }) {}
}

const Page = component(Header, (header) => <h1>{header.props.project}</h1>);

export function renderPage(project: string) {
  return renderToString(() => <Page project={project} />);
}

export function attachPage(container: HTMLElement, project: string) {
  return hydrate(() => <Page project={project} />, container);
}
```

Call `renderPage` in the server entry and `attachPage` in the client entry. The client receives a disposer. Call it when removing the root. [Model startup](ssr.md) waits for client mount. See the [live example](examples.md) and [Solid entry file](../examples/solid/main.tsx).
