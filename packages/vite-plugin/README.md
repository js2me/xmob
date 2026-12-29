# @xmob/vite-plugin

Automatic tracking for React, Solid and Vue on Vite 6, 7 and 8. Keep your framework and its Vite plugin installed. The xmob plugin runs at build time.

## React

```sh
npm install @xmob/core @xmob/react
npm install -D @xmob/vite-plugin
```

Add `xmob()` to `vite.config.ts`.

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), react()] });
```

## Solid

```sh
npm install @xmob/core @xmob/solid
npm install -D @xmob/vite-plugin
```

The plugin detects Solid in `vite.config.ts`.

```ts
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), solid()] });
```

## Vue

```sh
npm install @xmob/core @xmob/vue
npm install -D @xmob/vite-plugin
```

Add `xmob()` alongside `vue()` from `@vitejs/plugin-vue`. In [Vue 3.5](https://www.npmjs.com/package/@xmob/vue), read stores directly in templates, `computed`, `watch` getters and `watchEffect`. Keep importing these functions from `vue`.

## Options

| Option      | Meaning                                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------ |
| `framework` | Detect Solid or Vue, defaulting to React. Set `'react'`, `'solid'` or `'vue'` to override. `false` enables aliases only. |
| `compat`    | Default `false`. Pass `true` for all aliases or an array of exact package names.                                         |

## Migrate from MobX

Keep your imports and existing MobX packages for TypeScript. Change the `xmob()` call in your Vite config to match your framework.

- Solid uses `xmob({ compat: ['mobx', 'mobx-solid'] })`.
- React uses `xmob({ compat: ['mobx', 'mobx-react-lite'] })`.

Vite redirects `mobx` to `@xmob/core/mobx`, `mobx-solid` to `@xmob/solid` and `mobx-react-lite` to `@xmob/react` only when selected. Deep imports and other package names stay unchanged. The plugin follows nested consumers in SSR and Vitest. Use the same Vite config for the app and its tests.

With `compat: true` or a list that includes `'mobx'`, the plugin accepts legacy decorator calls such as `computed.struct(this, 'params')` and `action.bound(this, 'setInput')`. Call `makeObservable(this)` after initializing the fields. This also works for decorators stored on a prototype by precompiled libraries. The adapter stays out of builds that leave `mobx` untouched.

After verifying the app, replace your own imports with `@xmob/core` and the matching adapter. Keep only the aliases still needed by dependencies. See the [migration guide](https://js2me.github.io/xmob/migration.html) or [copy the AI migration prompt](https://js2me.github.io/xmob/migration.html#migrate-with-an-ai-agent).

## Shared application code

Use `@xmob/core` in both React and Solid. Ordinary functions can read stores directly in JSX. Use `component(Model, view)` for a local model with live props. Each build binds these imports to the matching adapter. There is no global renderer setting.

```tsx
import { component } from '@xmob/core';

class Row {
  constructor(readonly props: { file: string }) {}
}

export const FileRow = component(Row, (row) => <li>{row.props.file}</li>);
```

The plugin resolves static imports of `component` and `observer` in application JavaScript and TypeScript, including aliases, namespace imports and re-exports. It leaves type-only imports alone. These bindings require the plugin in the build that processes the source file. Use the same plugin in Vitest when tests render views.

Inside a [nested JSX function](https://github.com/js2me/xmob/blob/main/docs/models.md#inject-a-parent-model), call `const model = inject.get(Model)` to read the closest matching model. Use a direct import from `@xmob/core` or `@xmob/core/di`. Named aliases and namespace imports work. The plugin binds direct calls in the view body to its framework context. Capture the result for use in event handlers.

The same bridge supports `inject.optional`, `inject.scoped`, `inject.singleton`, `inject.factory` and `inject.lazy`. Capture a factory in the view body and invoke it from an event handler. A direct `inject(Class)` call in JSX creates a fresh instance for each render. React releases the previous instance on the next commit and Solid releases it when the expression is cleaned up. Use a model field to keep state across renders.

## Constructor calls

In application JavaScript and TypeScript, `xmob()` recognizes standalone constructor statements that call the global `fetch`, `setTimeout` or `setInterval`. The same rules apply to `window` and `globalThis`, to `void` statements and to fetch chains ending in `.then()`, `.catch()` or `.finally()`.

```ts
class Feed {
  constructor() {
    void fetch('/api/feed')
      .then((response) => response.json())
      .then(show);
    window.setTimeout(hideBanner, 3000);
    setInterval(refresh, 60000);
  }
}
```

During preparation of a component model or its injected services, the entire statement waits for client mount. Arguments are evaluated then, so a read of `window.location` inside a call is safe on the server. Conditions and other statements in the constructor still run immediately. Regular `new Feed()` outside a staged scope keeps its original timing. Global functions are never patched.

- The declaring scope clears timers and aborts requests when it closes. A signal from `Request` or `RequestInit` is combined with the scope signal using `AbortSignal.any`.
- The transform skips local bindings, custom methods like `api.fetch()`, field initializers, nested callbacks and results used by another expression, including `const id = setInterval(...)`. Those calls keep their original behavior.
- For a custom client, an assigned result or a sequence that must run together, put the code in the model's [`onMount(signal)` method](https://github.com/js2me/xmob/blob/main/docs/ssr.md). For work that depends on changing props, use [`autorun` with `onCleanup`](https://github.com/js2me/xmob/blob/main/docs/reactions.md#restart-work-when-inputs-change).

## Transform rules

- React mode tracks the body of synchronous PascalCase function components, arrows, default exports, `memo` and `forwardRef` in application `.tsx` or `.jsx` files. It recognizes returned JSX, mapped JSX children, React element factories and local components used as JSX tags. It preserves the original export and skips recognized `observer` and `useObserver` calls.
- The plugin skips JSX helpers such as `Heading(text: string)`. It recognizes direct calls, local `const` aliases and callbacks passed to `map`, `flatMap`, `Array.from` or `React.Children.map`. JSX tags, `createElement`, `memo` and `forwardRef` take precedence. Render components through React, including in tests.
- The plugin analyzes one file at a time. A helper that takes an object and is called only from another file can look like a component. Use a name such as `renderHeading` or put `/** @xmob-helper */` directly above its declaration to keep hooks out of it. If a component returns only a call to an imported helper, wrap the component in `observer` so reads inside the helper trigger updates.
- Use `observer` from `@xmob/core` for a render function the transform cannot identify, such as an exported primitive-only render function with no local JSX use. Class components, generators and async components are excluded. A callback invoked outside render needs its own boundary.
- Solid mode inserts a virtual module to enable tracking once. Use expressions in JSX or Solid computations so that Solid can re-evaluate them.
- Vue mode tracks compiled `.vue` templates and static imports of `computed`, `watch` and `watchEffect` in application code. Server builds skip this transform.
- The plugin lowers standard decorators in application source before React Fast Refresh or the Solid compiler parses it. Use `@observable accessor` and disable TypeScript's `experimentalDecorators` mode.
- Files in `node_modules`, virtual modules and raw, URL or worker requests are skipped. The plugin deduplicates `@xmob/core`, the selected adapter and the UI framework. Vite prepares the adapter's virtual imports and the generated model helpers together in development so hydration uses one framework instance. Production builds tree-shake unused model and DI code.
