# Solid

For Solid 1.9, [install](getting-started.md#solid) `@xmob/core`, `@xmob/solid` and `@xmob/vite-plugin`. Keep `vite-plugin-solid` in your Vite config. The xmob plugin sets up tracking before the JSX modules run.

## Reading observable values in JSX {#keep-reads-inside-reactive-expressions}

```tsx
import { observable } from '@xmob/core';

export function FileCount() {
  const files = observable.array(['index.ts']);
  return <button onClick={() => files.push('test.ts')}>{files.length} files</button>;
}
```

Solid runs the component body once per mount. Each `FileCount` instance gets its own array. Only the JSX expressions that read it need to update.

`const total = files.length` in the component body captures the initial value. Read `files.length` in JSX or call an accessor such as `const total = () => files.length` there.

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

Keep calculations that read Solid signals inside a Solid computation. An xmob reaction on its own won’t subscribe to those signals.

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

[Live example](examples.md) · [Solid entry point](../examples/solid/main.tsx)
