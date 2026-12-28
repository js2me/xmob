import { build } from 'esbuild';
import { zipSync } from 'fflate';
import { copyFile, mkdir, readFile, writeFile, rm, readdir } from 'node:fs/promises';

const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const manifest = JSON.parse(await readFile('manifest.json', 'utf8'));
const outdir = 'dist';
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir);
await build({
  entryPoints: ['src/background.ts', 'src/devtools.ts', 'src/page.ts', 'src/panel.tsx'],
  bundle: true,
  format: 'iife',
  minify: true,
  legalComments: 'eof',
  target: 'chrome116',
  jsx: 'automatic',
  outdir,
});
for (const page of ['devtools.html', 'panel.html']) await copyFile(page, outdir + '/' + page);
await copyFile('icon.png', outdir + '/icon.png');
await writeFile(
  outdir + '/manifest.json',
  JSON.stringify({ ...manifest, version }, null, 2) + '\n',
);

// The ZIP root is itself a loadable, unpacked Chrome extension.
const files = {};
for (const file of (await readdir(outdir)).sort())
  files[file] = await readFile(outdir + '/' + file);
const archive = 'artifacts/xmob-chrome-extension-' + version + '.zip';
await mkdir('artifacts', { recursive: true });
await writeFile(archive, zipSync(files, { mtime: new Date('2020-01-01T00:00:00Z') }));
console.log('Built ' + outdir + '/ and ' + archive);
