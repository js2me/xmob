import solid from 'vite-plugin-solid';
import xmob from '@xmob/vite-plugin';
import { defineConfig } from 'vite';

// The extension tests run React and Solid concurrently with different optimized dependencies.
export default defineConfig({ cacheDir: 'node_modules/.vite', plugins: [xmob(), solid()] });
