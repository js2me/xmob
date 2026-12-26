# @xmob/vite-plugin

Automatic tracking for Vite. Install `@xmob/core` and the adapter matching the framework in the app. The plugin runs at build time.

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), react()] });
```

For Solid, use `plugins: [xmob(), solid()]` with `solid` from `vite-plugin-solid`.

## Options

| Option      | Meaning                                                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `framework` | Detect the Solid plugin, otherwise use React. Set `'react'` or `'solid'` explicitly to override. `false` disables source transforms for alias-only use. |
| `compat`    | Default `false`. Pass `true` for all aliases or an array of exact package names.                                                                        |

`xmob({ compat: ['mobx', 'mobx-react-lite'] })` redirects `mobx` to `@xmob/core` and `mobx-react-lite` to `@xmob/react`. The third supported alias is `mobx-solid` to `@xmob/solid`. Deep imports and other package names are unchanged. Vite aliases only apply to modules that Vite processes. See [TypeScript and Vitest configuration](https://github.com/js2me/xmob/blob/main/docs/migration.md).

## Transform rules

- React mode tracks the body of synchronous PascalCase function components, arrows, default exports, `memo` and `forwardRef` in application `.tsx` or `.jsx` files. It recognizes returned JSX, mapped JSX children, React element factories and local components used as JSX tags. It preserves the original export and skips recognized `observer` and `useObserver` calls.
- Use `observer` for a render function the transform cannot identify, such as an exported primitive-only render function with no local JSX use. Class components, generators and async components are excluded. A callback invoked outside render needs its own boundary.
- Solid mode inserts a virtual module to enable tracking once. Use expressions in JSX or Solid computations so that Solid can re-evaluate them.
- The plugin lowers standard decorators in application source before React Fast Refresh or the Solid compiler parses it. Use `@observable accessor` and disable TypeScript's `experimentalDecorators` mode.
- Files in `node_modules`, virtual modules and raw, URL or worker requests are skipped. The plugin adds `@xmob/core` and the UI runtime to Vite's deduplication list.
