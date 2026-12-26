import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [xmob(), react()] });
