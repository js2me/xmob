# Vite plugin

Install `@xmob/vite-plugin` as a development dependency for Vite 6, 7 or 8. Start with the [React, Solid, or Vue config](getting-started.md#add-xmob-to-an-existing-app). Add `xmob()` to every build that runs your components, including SSR and browser tests. If the app works but a test fails with [`xmob() needs Vite`](errors/1.md), check which config the test loads.

## Plugin options {#options}

| Option             | Default | How it works                                                                                                                                      |
| ------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `framework`        | Auto    | Detects Solid or Vue from the installed Vite plugins and defaults to React. Set `'react'`, `'solid'` or `'vue'` explicitly to override detection. |
| `framework: false` | —       | Applies import aliases only. Skips JSX tracking, model binding and constructor transforms.                                                        |
| `compat`           | `false` | Pass a list of package names to redirect those imports, or `true` for all three aliases below.                                                    |

For example, a TypeScript library without JSX can redirect just `mobx`.

```ts
import { defineConfig } from 'vite';
import xmob from '@xmob/vite-plugin';

export default defineConfig({
  plugins: [xmob({ framework: false, compat: ['mobx'] })],
});
```

## Which MobX imports get redirected? {#mobx-compatibility}

During [migration](migration.md#mobx-imports), keep your React or Solid plugin. Use `xmob({ compat: ['mobx', 'mobx-react-lite'] })` for React or `xmob({ compat: ['mobx', 'mobx-solid'] })` for Solid. The example above uses `framework: false` because it only needs aliases.

| Import today      | Module loaded by Vite | Direct import after migration |
| ----------------- | --------------------- | ----------------------------- |
| `mobx`            | `@xmob/core/mobx`     | `@xmob/core`                  |
| `mobx-solid`      | `@xmob/solid`         | `@xmob/solid`                 |
| `mobx-react-lite` | `@xmob/react`         | `@xmob/react`                 |

The name has to match exactly. Enabling `mobx` leaves `mobx-view-model` and imports from subdirectories alone. The `mobx` alias exposes the store API and integration hooks. This keeps dependency injection out of dynamic namespace lookups. Import DI functions directly from `@xmob/core`.

Vite redirects imports in development, production builds and workers. For SSR and Vitest, the plugin follows dependencies declared in `package.json`, including `peerDependencies` and `optionalDependencies`. It keeps packages that use MobX and their parents in Vite’s build and optimizes CommonJS entry points when needed. Share the config across builds and tests.

Check for a second copy of MobX if you run code directly in Node, mark a dependency as `external` or use a library with MobX bundled inside it. Vite can’t rewrite imports it never sees. TypeScript keeps reading the installed packages’ declarations until you [change the imports in your source](migration.md#finish-the-migration).

## How JSX tracking works {#tracking-jsx}

**React.** In `.tsx` and `.jsx` files, the plugin recognizes synchronous components named in PascalCase, default exports, `memo`, `forwardRef`, common ways of returning JSX and local functions used as JSX tags. It skips class components, generators and async functions. If a function returns only text, [wrap it in `observer`](react.md#explicit-tracking).

The plugin skips JSX helpers such as `Heading(text: string)`. It recognizes direct calls, local `const` aliases and callbacks passed to `map`, `flatMap`, `Array.from` or `React.Children.map`. JSX tags, `createElement`, `memo` and `forwardRef` take precedence. Render components through React, including in tests.

The plugin analyzes one file at a time. A helper that takes an object and is called only from another file can look like a component. Use a name such as `renderHeading` or put `/** @xmob-helper */` directly above its declaration to keep hooks out of it. If a component returns only a call to an imported helper, wrap the component in `observer` so reads inside the helper trigger updates.

**Solid.** The plugin registers xmob as an external source with Solid. Read fields inside [reactive expressions](solid.md#keep-reads-inside-reactive-expressions) so Solid knows which parts of the page depend on them.

If the Solid adapter needs polyfills, put side-effect imports such as `import './polyfills'` at the top of your JSX entry file, before imports that bind runtime values. The plugin loads the adapter after these setup imports. Type-only imports can appear among them.

A static import of `component` or `observer` from `@xmob/core` binds to the renderer for that build. You can rename imports, use a namespace import (`import * as`) or re-export the functions. Type imports stay as they are. A React app and a separately built Solid app can share state on one page.

### Calling inject from JSX {#injection-in-jsx-functions}

In a synchronous `.tsx` or `.jsx` component, [`const model = inject.get(Model)`](models.md#inject-a-parent-model) starts the search in the closest enclosing `component`. Import `inject` from `@xmob/core` or `@xmob/core/di`. A renamed import or a namespace works too. The plugin handles direct calls in ordinary JSX functions and in `observer` and `component` views. It reads the framework context once per render, so a conditional lookup keeps React hooks in the same order.

Each `inject(Class, ...args)` call creates an instance. In JSX it lasts until React replaces that render or Solid disposes the expression. Keep the instance in a model field for state that should survive renders. To create one on click, capture `inject.factory(Class)` or [`inject.lazy`](api/inject.md#lazy) in the component body and call it in the handler.

Get the service in the component body and pass it to your event handler. A call to `inject` inside a separate helper, event handler or async callback follows the [usual rules for dependency injection](di.md#resolve-dependencies).

## Which constructor calls wait for mount? {#constructor-calls}

When a component model or its services are being prepared, the plugin can defer a standalone call in a constructor. Whether you save its return value matters. Compare the two timer calls below.

| Code in a constructor                                              | When it runs                                        |
| ------------------------------------------------------------------ | --------------------------------------------------- |
| `fetch(url).then(read).catch(report)`                              | On mount, including the arguments and promise chain |
| `void window.fetch(url)`                                           | On mount                                            |
| `setTimeout(show, 500)` or `globalThis.setInterval(refresh, 1000)` | On mount                                            |
| `this.timer = setTimeout(show, 500)`                               | Immediately. The constructor needs the timer ID.    |
| `const response = fetch(url)`                                      | Immediately. The constructor keeps the promise.     |
| `api.fetch()` or a local function called `fetch`                   | At the usual point in your code                     |
| A field initializer, helper method or nested callback              | At the usual point in your code                     |

A surrounding `if` still runs in the constructor. If you call `new Store()` outside model or service preparation, the calls run as written. Browser globals stay untouched. For a custom client or a group of operations that need to share a handle, start them in [`onMount(signal)`](api/component.md#lifetime) and return a cleanup function.

## Which files does the plugin process? {#files-and-bundling}

In React and Solid mode, the plugin transforms application JavaScript and TypeScript, including standard decorators. In Vue mode it connects `@xmob/vue` to compiled `.vue` templates and processes static imports of `computed`, `watch` and `watchEffect` from `vue` only in the client build.

The plugin skips `node_modules`, virtual modules, declaration files and imports with `?raw`, `?url`, `?worker` or `?sharedworker`. Aliases in `compat` work independently of those transforms. If your library calls `component`, run the plugin when building the library.

Vite uses one copy of the core, the chosen adapter and the UI framework. In development it prepares the virtual runtime dependencies together. In production, ordinary JSX components that only read a store can leave model and DI code out of the bundle.
