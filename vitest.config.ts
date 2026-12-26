import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Node's default export condition for Solid selects the static server renderer.
    alias: [
      { find: /^solid-js$/, replacement: 'solid-js/dist/solid.js' },
      { find: /^solid-js\/web$/, replacement: 'solid-js/web/dist/web.js' },
    ],
  },
});
