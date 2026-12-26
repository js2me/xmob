import solid from 'vite-plugin-solid';
import xmob from '@xmob/vite-plugin';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [xmob(), solid()] });
