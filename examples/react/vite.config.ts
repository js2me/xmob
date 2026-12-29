import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';
import { defineConfig } from 'vite';

// The extension tests run React and Solid concurrently with different optimized dependencies.
export default defineConfig({ cacheDir: 'node_modules/.vite', plugins: [xmob(), react()] });
