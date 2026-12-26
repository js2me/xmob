import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const core = '@xmob/core';
const ui = ['react', 'solid-js'];
const cases = [
  ['Core (all exports)', core, '*', [], 6 * 1024],
  ['Class store', core, '{makeAutoObservable, autorun}'],
  [
    'GitHome imports',
    core,
    '{observable, actionBound, computed, runInAction, reaction, observableRef, compareShallow, action, compareStructural, computedStruct, autorun, untracked, configure, observableShallow}',
  ],
  ['signal', core + '/signals', '{signal}'],
  ['Signals', core + '/signals', '*'],
  ['DI', core + '/di', '*'],
  ['Modules including DI', core + '/modules', '*'],
  ['React adapter', '@xmob/react', '*', [...ui, core]],
  ['Solid adapter', '@xmob/solid', '*', [...ui, core]],
  ['React auto tracking + core', '@xmob/react', '{useObserver}', ui],
  ['Solid auto tracking + core', '@xmob/solid', '{enableObservableTracking}', ui],
];

console.log('ES2022, ESM, minified bytes, gzip level 9');
console.log('Entry'.padEnd(32), 'Minified'.padStart(8), 'Gzip'.padStart(7), 'KiB'.padStart(7));
for (const [name, pkg, names, external = [], limit] of cases) {
  const result = await build({
    stdin: { contents: `export ${names} from '${pkg}';`, resolveDir: process.cwd() },
    external,
    target: 'es2022',
    bundle: true,
    minify: true,
    treeShaking: true,
    format: 'esm',
    write: false,
    metafile: true,
  });
  const code = result.outputFiles[0].contents;
  const gzip = gzipSync(code, { level: 9 }).length;
  const included = Object.entries(Object.values(result.metafile.outputs)[0].inputs)
    .filter(([, size]) => size.bytesInOutput > 0)
    .map(([path]) => path);
  const optional = pkg.endsWith('/modules') || pkg.endsWith('/di') || pkg.endsWith('/signals');
  if (!optional && included.some((path) => /\/(di|signals|modules)\.js$/.test(path))) {
    throw new Error('Optional features bundled into ' + name);
  }
  if (pkg === core && included.some((path) => !path.includes('packages/core/dist/'))) {
    throw new Error('Unexpected runtime dependency in ' + name);
  }
  if (
    name === 'signal' &&
    included.some((path) => /\/(observable|collections|di|modules)\.js$/.test(path))
  ) {
    throw new Error('A standalone signal pulled in unrelated code');
  }
  console.log(
    name.padEnd(32),
    String(code.length).padStart(8),
    String(gzip).padStart(7),
    (gzip / 1024).toFixed(2).padStart(7),
  );
  if (limit && gzip > limit) throw new Error(`${name} exceeds ${limit} gzip bytes`);
}
