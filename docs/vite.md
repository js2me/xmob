# Vite plugin

`@xmob/vite-plugin` supports Vite 6, 7 and 8. Install it as a development dependency. Add `xmob()` next to your framework plugin in the browser, SSR and UI test configurations. See the [React and Solid configurations](getting-started.md#add-xmob-to-an-existing-app). If a view runs without the transform, see [`xmob() needs Vite` (xmob 1)](errors/1.md).

## Options

| Option             | Default   | Behavior                                                                                                   |
| ------------------ | --------- | ---------------------------------------------------------------------------------------------------------- |
| `framework`        | Automatic | Select Solid when the Solid plugin is present and React otherwise. Set `'react'` or `'solid'` to override. |
| `framework: false` | —         | Keep aliases only. Disable JSX tracking, model binding and the constructor transform.                      |
| `compat`           | `false`   | Use `true` for all supported aliases or an array of exact package names.                                   |

```ts
import { defineConfig } from 'vite';
import xmob from '@xmob/vite-plugin';

export default defineConfig({
  plugins: [xmob({ framework: false, compat: ['mobx'] })],
});
```

This configuration maps `mobx` to the store exports of `@xmob/core`. Import dependency injection APIs from `@xmob/core` directly. The other aliases are `mobx-react-lite` to `@xmob/react` and `mobx-solid` to `@xmob/solid`. Deep imports and externalized dependencies bypass these aliases. See [migration](migration.md#mobx-imports) for TypeScript and Vitest.

## Tracking JSX

In `.tsx` and `.jsx` files, the React transform recognizes synchronous PascalCase components, default exports, `memo`, `forwardRef`, common JSX returns and local functions used as JSX tags. It skips class components, generators and async functions. For a function whose return is difficult to identify, use [explicit tracking](react.md#explicit-tracking).

In Solid, the plugin connects observable tracking to Solid's external source API. Keep reads inside [reactive expressions](solid.md#keep-reads-inside-reactive-expressions).

Static imports of `component` and `observer` from `@xmob/core` bind to the renderer selected for that build. Import aliases, namespace imports and re-exports are supported. Type-only imports stay unchanged. Independently built React and Solid apps can share state on one page.

### Injection in JSX functions

In a synchronous `.tsx` or `.jsx` component, [`const model = inject(Model)`](models.md#inject-a-parent-model) resolves against the nearest enclosing `component`. The transform recognizes direct calls imported from `@xmob/core` or `@xmob/core/di`, including named aliases and namespace access. It also handles `observer` and `component` views. It reads the framework context once per render, so conditional lookups keep the same React hook order.

Import `inject` directly from xmob in the view file. Calls inside separate helpers, event handlers and asynchronous callbacks keep their ordinary [DI context rules](di.md#resolve-dependencies). Capture the injected value in the component body and pass it to those callbacks.

## Constructor calls

The transform looks for standalone statements in class constructors. During preparation of a component model or its injected services, recognized statements wait for client mount. The framework owns cancellation and cleanup.

| Statement                                                          | Timing                                      |
| ------------------------------------------------------------------ | ------------------------------------------- |
| `fetch(url).then(read).catch(report)`                              | Deferred, including the arguments and chain |
| `void window.fetch(url)`                                           | Deferred                                    |
| `setTimeout(show, 500)` or `globalThis.setInterval(refresh, 1000)` | Deferred                                    |
| `this.timer = setTimeout(show, 500)`                               | Immediate because the handle is used        |
| `const response = fetch(url)`                                      | Immediate because the promise is used       |
| `api.fetch()` or a locally declared `fetch`                        | Normal JavaScript timing                    |
| A field initializer, helper method or nested callback              | Normal JavaScript timing                    |

Conditions surrounding a statement still run in the constructor. A normal `new Store()` outside a staged scope preserves the original timing. The plugin does not patch browser globals. Use [`onMount(signal)`](ssr.md#custom-startup-with-onmount) for custom clients, related operations or an assigned result.

## Files and bundling

The plugin processes application JavaScript and TypeScript, including standard decorators. It skips dependencies in `node_modules`, virtual modules, declaration files and raw, URL or worker requests. If a library ships JSX helpers already compiled into a dependency, apply the plugin while building the source that uses `component`.

The plugin deduplicates the core, selected adapter and UI framework. Vite prepares the virtual runtime dependencies together in development. Production bundling removes unused model and DI code for ordinary tracked views.
