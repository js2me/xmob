# Solid

For Solid 1.9, [install](getting-started.md#solid) `@xmob/core`, `@xmob/solid` and `@xmob/vite-plugin`. Add `xmob()` alongside `solid()` in Vite. The xmob plugin sets up tracking before the JSX modules run.

## Reading observable values in JSX {#keep-reads-inside-reactive-expressions}

```tsx
import { observable } from '@xmob/core';

export function FileCount() {
  const files = observable.array(['index.ts']);
  return <button onClick={() => files.push('test.ts')}>{files.length} files</button>;
}
```

Solid runs the component body once per mount. Each `FileCount` gets its own `files` array. The first click adds `test.ts` and the count goes from 1 to 2.

Writing `const total = files.length` in the component body leaves `total` at its initial value. Read `files.length` in JSX or define `const total = () => files.length` and call `total()` in JSX.

`obs` is deprecated and remains available for `mobx-solid` compatibility. With `xmob()`, read observables directly in JSX or use [`createMemo`](#combine-solid-signals-with-xmob) to cache a derived value. Without the plugin, call `enableObservableTracking()` from `@xmob/solid` before creating reactive computations.

## Filter an xmob array with a Solid signal {#combine-solid-signals-with-xmob}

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

Enter `model` in the search field. The list goes empty. Click **Add model** and `model.ts` appears.

xmob reactions don’t subscribe to Solid signals. Here `createMemo` recalculates `matches` when either the `query` signal or the `files` array changes.

## Keep or recreate a model {#component-lifetime}

A [component model](models.md) lives as long as its Solid owner. Updating props keeps the same instance. To start over when an ID changes, wrap the component in `<Show keyed when={id()}>` and use a function child.

A nested function can call [`const model = inject.get(Model)`](models.md#inject-a-parent-model) once and read the model’s fields inside JSX.

## Attach Solid to server-rendered HTML {#hydrate-server-html}

Build the server entry with Solid SSR and enable hydration in the client build. Give both sides the same initial props. If your framework already handles hydration, use its normal startup code.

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

Call `renderPage(project)` on the server. In the browser, pass the container with that HTML and the same project name to `attachPage(container, project)`. Call the function it returns when removing the root. [Model subscriptions](ssr.md) start after the client mounts the component.

[Live example](examples.md) · [Solid entry point](../examples/solid/main.tsx)
