import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const core = '@xmob/core';
const subscribe = core + '/subscribe';
const allCore = "export * from '@xmob/core';";
const allMobx = "export * from '@xmob/core/mobx';";
const internal = '@xmob/core/internal';
const queries = '@xmob/queries';
const api = '@xmob/queries-api';
const routing = '@xmob/routing';
const ui = ['react', 'solid-js'];
// Only builds shipping the full injection API pay for owned models and lazy factories.
const modelBudget = 768;
const coreBudget = 8_000;
const budget = 6 * 1024 + modelBudget;
const search = '{parseSearchString,buildSearchString}';
const modelStore = "export {makeAutoObservable, inject} from '@xmob/core';";
const di =
  '{createInjector, Injector, Injectable, InjectionToken, inject, getCurrentInjector, runInInjectionContext}';
const view = '{renderComponent as component}';
const mounted = modelStore + "export {mountFetch, mountTimer} from '@xmob/core/model';";
const cases = [
  ['Core (all exports)', core, '*', [], coreBudget],
  ['MobX exports plus subscribe', subscribe, '{subscribe}', [], coreBudget, allMobx],
  ['Core plus subscribe', subscribe, '{subscribe}', [], undefined, allCore],
  [
    'Observable, computed, subscribe',
    subscribe,
    '{subscribe}',
    [],
    coreBudget,
    "export {observable, computed} from '@xmob/core';",
  ],
  ['Queries (external core)', queries, '*', [core]],
  ['Queries including core', queries, '*'],
  ['Query only', queries, '{query}'],
  ['Client only', queries, '{createQueryClient}'],
  ['Infinite query only', queries, '{infiniteQuery}'],
  ['Queries API (external peers)', api, '*', [core, queries]],
  ['Queries API including peers', api, '*'],
  ['HTTP client only', api, '{HttpClient}'],
  ['Routing (external core)', routing, '*', [core]],
  ['Routing including core', routing, '*'],
  ['Router only', routing, '{createRouter}'],
  ['Memory history only', routing, '{createMemoryHistory}'],
  ['URL query only', routing, '{createQueryParams}'],
  ['URL search helpers only', routing, search],
  ['Class store', core, '{makeAutoObservable, autorun}', [], 4.5 * 1024],
  [
    'GitHome imports',
    core,
    '{observable, actionBound, computed, runInAction, reaction, observableRef, compareShallow, action, compareStructural, computedStruct, autorun, untracked, configure, observableShallow}',
  ],
  ['Internal reference box', internal, '{signal}', [], 1024],
  ['Scoped autorun', core, '{autorun}'],
  ['DI', core, di, [], 2 * 1024],
  ['Modules including DI', core + '/modules', '*'],
  ['Model scope including DI', core + '/model', '{createModel}'],
  ['React component + tracking', '@xmob/react/runtime', '*', ui],
  ['Solid component + tracking', '@xmob/solid/runtime', '*', ui],
  ['React class model + DI', '@xmob/react/runtime', view, ui, budget, modelStore],
  ['Solid class model + DI', '@xmob/solid/runtime', view, ui, budget, modelStore],
  ['React class + DI + fetch/timers', '@xmob/react/runtime', view, ui, budget, mounted],
  ['Solid class + DI + fetch/timers', '@xmob/solid/runtime', view, ui, budget, mounted],
  ['React class + timers + child DI', '@xmob/react/runtime', '*', ui, 7 * 1024, mounted],
  ['Solid class + timers + child DI', '@xmob/solid/runtime', '*', ui, budget, mounted],
  ['React adapter', '@xmob/react', '*', [...ui, core]],
  ['Solid adapter', '@xmob/solid', '*', [...ui, core]],
  ['Vue adapter', '@xmob/vue', '*', ['vue', core]],
  ['React auto tracking + core', '@xmob/react', '{useObserver}', ui],
  ['Solid auto tracking + core', '@xmob/solid', '{enableObservableTracking}', ui],
  ['Vue auto tracking + core', '@xmob/vue', '*', ['vue']],
];

console.log('ES2022, ESM, minified bytes, gzip level 9');
console.log('Entry'.padEnd(32), 'Minified'.padStart(8), 'Gzip'.padStart(7), 'KiB'.padStart(7));
for (const [name, pkg, names, external = [], limit, extra = ''] of cases) {
  const result = await build({
    stdin: {
      contents:
        extra +
        `export ${names} from '${pkg}';` +
        (pkg === '@xmob/solid/runtime'
          ? "import {enableObservableTracking} from '@xmob/solid'; enableObservableTracking();"
          : ''),
      resolveDir: process.cwd(),
    },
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
  const [output] = Object.values(result.metafile.outputs);
  if (pkg === core && names === '*' && output.exports.length !== 65) {
    throw new Error(`Expected all 65 core exports, got ${output.exports.length}`);
  }
  if (
    pkg === subscribe &&
    output.exports.length !== (extra === allMobx ? 62 : extra === allCore ? 66 : 3)
  )
    throw new Error('Missing exports in ' + name);
  if (
    (name === 'Scoped autorun' || name === 'Class store') &&
    /WHEN_(ABORTED|TIMEOUT|CANCELLED)|fireImmediately/.test(result.outputFiles[0].text)
  )
    throw new Error('Unused reaction or when logic bundled into ' + name);
  const included = Object.entries(output.inputs)
    .filter(([, size]) => size.bytesInOutput > 0)
    .map(([path]) => path);
  if (
    included.some((path) => path.endsWith('/devtools.js')) ||
    /recordUntil|\.devtools\b/.test(result.outputFiles[0].text)
  )
    throw new Error('Development inspector bundled into ' + name);
  const usesInternal = pkg === queries || pkg === api || pkg === routing;
  if (
    usesInternal &&
    output.imports.some(({ path }) => path.startsWith(core + '/') && path !== internal)
  )
    throw new Error(name + ' imports an unsupported core entry');
  if (
    pkg !== queries &&
    pkg !== api &&
    included.some((path) => path.includes('packages/queries/'))
  ) {
    throw new Error('Queries bundled into ' + name);
  }
  if (
    pkg === queries &&
    (included.some((path) => !/packages\/(core|queries)\/dist\//.test(path)) ||
      (names !== '*' && included.some((path) => path.endsWith('/mutation.js'))) ||
      (names !== '*' &&
        names !== '{infiniteQuery}' &&
        included.some((path) => path.endsWith('/infinite.js'))) ||
      (name === 'Client only' && included.some((path) => path.endsWith('/query.js'))))
  )
    throw new Error('Unexpected dependencies in ' + name);
  if (
    included.some(
      (path) =>
        path.includes('/dist/cli/') ||
        /\/(cli|generate|testing|zod)\.js$/.test(path) ||
        (pkg !== api && path.includes('packages/queries-api/')),
    ) ||
    (pkg === api &&
      included.some(
        (path) =>
          !/packages\/(core|queries|queries-api)\/dist\//.test(path) ||
          (names === '{HttpClient}' && path.includes('packages/queries/')),
      ))
  )
    throw new Error('Unexpected API dependencies in ' + name);
  if (pkg !== routing && included.some((path) => path.includes('packages/routing/'))) {
    throw new Error('Routing bundled into ' + name);
  }
  if (pkg === routing) {
    const onlyUrl = names === '{createQueryParams}' || names === search;
    const noRouter = onlyUrl || names === '{createMemoryHistory}';
    if (
      included.some(
        (path) =>
          !/packages\/(core|routing)\/dist\/|\/path-to-regexp\/dist\//.test(path) ||
          (noRouter && /path-to-regexp|\/(router|route|virtual|browser|di)\.js$/.test(path)) ||
          (onlyUrl && path.endsWith('/history.js')) ||
          (names === search && !path.endsWith('/search.js')),
      )
    )
      throw new Error('Unexpected dependencies in ' + name);
  }
  if (usesInternal && included.some((path) => path.endsWith('/core/dist/di.js')))
    throw new Error('Injector implementation bundled into ' + name);
  const optional = usesInternal || /\/(modules|di|model|runtime)$/.test(pkg);
  const subscriptions = included.some((path) => path.endsWith('/effects.js'));
  const withDI = (pkg === core && (names === '*' || names === di)) || extra === allCore;
  if (included.some((path) => path.endsWith('/core/dist/subscribe.js')) !== (pkg === subscribe))
    throw new Error('Unexpected fixed subscription dependencies in ' + name);
  if (
    names === di &&
    included.some((path) => !/\/(di|inject|tokens|context|shared|mount)\.js$/.test(path))
  ) {
    throw new Error('DI pulled in unrelated code');
  }
  if (
    !optional &&
    included.some(
      (path) =>
        /\/(modules|model|runtime)\.js$/.test(path) ||
        (!withDI &&
          (/\/(di|inject|tokens|mount)\.js$/.test(path) ||
            (!subscriptions && path.endsWith('/context.js')))),
    )
  ) {
    throw new Error('Optional features bundled into ' + name);
  }
  if (
    !extra &&
    /\/(model|runtime)$/.test(pkg) &&
    included.some((path) => /\/(collections|modules)\.js$/.test(path))
  ) {
    throw new Error('A model pulled in unrelated features: ' + name);
  }
  if (
    extra !== mounted &&
    (pkg !== api || names !== '*') &&
    /AbortSignal\.any|clearInterval/.test(result.outputFiles[0].text)
  ) {
    throw new Error('Unused constructor helpers bundled into ' + name);
  }
  if (
    (pkg === core || pkg === internal || pkg === subscribe) &&
    included.some((path) => !path.includes('packages/core/dist/'))
  ) {
    throw new Error('Unexpected runtime dependency in ' + name);
  }
  if (
    (pkg === internal || usesInternal) &&
    included.some((path) =>
      /\/(collections|objects|modules|model|mount|inject)\.js$/.test(path),
    )
  ) {
    throw new Error('Reference storage pulled in unrelated code: ' + name);
  }
  console.log(
    name.padEnd(32),
    String(code.length).padStart(8),
    String(gzip).padStart(7),
    (gzip / 1024).toFixed(2).padStart(7),
  );
  if (limit && gzip > limit) throw new Error(`${name} exceeds ${limit} gzip bytes`);
}
