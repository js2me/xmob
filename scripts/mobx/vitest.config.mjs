import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const include = ['tests/reactivity/**/*.test.ts'];

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'xmob', include } },
      ...['mobx6', 'mobx7'].map((name) => ({
        resolve: {
          alias: {
            '@xmob/core':
              name === 'mobx6' ? name : fileURLToPath(new URL('./mobx7.mjs', import.meta.url)),
            'mobx-reference': name,
          },
        },
        test: {
          name,
          include,
          setupFiles: ['scripts/mobx/setup.mjs'],
        },
      })),
    ],
  },
});
