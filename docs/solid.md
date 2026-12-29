# Solid

For Solid 1.9, [install](getting-started.md#solid) `@xmob/core`, `@xmob/solid` and `@xmob/vite-plugin`. Keep `vite-plugin-solid` in your Vite config. The xmob plugin sets up tracking before the JSX modules run.

## Where to read the file count {#keep-reads-inside-reactive-expressions}

```tsx
import { observable } from '@xmob/core';

export function FileCount() {
  const files = observable.array(['index.ts']);
  return <button onClick={() => files.push('test.ts')}>{files.length} files</button>;
}
```

Solid runs the body of `FileCount` once per component instance. Each button gets its own array. The JSX expression `files.length` runs again when you add a file.

If you move the read to `const total = files.length` above the return statement, the label will stay at one. Use `const total = () => files.length` and call `total()` inside JSX to read the current length.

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

Type `model` in the filter and click **Add model**. The new file appears because `createMemo` tracks both `query()` and the xmob array. Keep calculations that read Solid signals inside a Solid computation. An xmob reaction on its own won’t subscribe to those signals.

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

Call `renderPage` on the server. In the browser, call `attachPage` on the container that holds that HTML. Save the function it returns and call it when removing the root. [Model subscriptions](ssr.md) start after the client mounts the component.

[Try the file list](examples.md) or open its [Solid entry point](../examples/solid/main.tsx).
