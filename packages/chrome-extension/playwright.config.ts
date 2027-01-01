import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  reporter: 'list',
  timeout: 45_000,
  expect: { timeout: 9_000 },
  webServer: ['react', 'solid'].map((app, i) => ({
    command:
      'node ../../node_modules/vite/bin/vite.js ../../examples/' +
      app +
      ' --host 127.0.0.1 --port ' +
      (4395 + i) +
      ' --strictPort --force',
    url: 'http://127.0.0.1:' + (4395 + i),
  })),
});
