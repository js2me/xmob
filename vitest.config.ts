import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: { exclude: [...configDefaults.exclude, 'packages/chrome-extension/tests/**'] },
  resolve: {
    // Node's default export condition for Solid selects the static server renderer.
    alias: [
      { find: /^solid-js$/, replacement: 'solid-js/dist/solid.js' },
      { find: /^solid-js\/web$/, replacement: 'solid-js/web/dist/web.js' },
    ],
  },
});
