import { resolve } from 'node:path';
import { build } from 'vite';

const docs = process.argv.includes('--docs');
for (const example of ['react', 'solid', 'modules', 'react-table']) {
  // Each embedded app owns its entire output directory. Relative asset URLs
  // let the same files run under the Pages subpath and in local previews.
  await build({
    root: resolve('examples', example),
    base: docs ? './' : '/',
    build: docs ? { outDir: resolve('docs/public/demos', example), emptyOutDir: true } : {},
  });
}
