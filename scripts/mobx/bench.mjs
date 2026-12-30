import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildSync } from 'esbuild';
import { benchmark } from './cases.mjs';

const chrome = process.env.CHROME_BIN;
const root = mkdtempSync(join(tmpdir(), 'xmob-bench-'));
const packages = ['@xmob/core', 'mobx6', 'mobx7'];

function prepare(pkg) {
  const { version } = JSON.parse(readFileSync(`node_modules/${pkg}/package.json`, 'utf8'));
  const label = pkg === '@xmob/core' ? 'xmob (local)' : 'MobX ' + version;
  const comparison = pkg === 'mobx6' ? 'comparer' : 'compareStructural';
  const { outputFiles } = buildSync({
    stdin: {
      contents: `export {
        makeAutoObservable, autorun, computed, observable, runInAction,
        reaction, isObservable, toJS, ${comparison}
      } from '${pkg}'`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    format: 'iife',
    globalName: 'library',
    platform: 'browser',
    target: 'es2022',
    define: { 'process.env.NODE_ENV': '"production"' },
    minify: true,
    write: false,
  });
  const code = `"use strict";\n${outputFiles[0].text}\nconst result = JSON.stringify((${benchmark})(library));`;
  const file = join(root, pkg.replace('/', '-') + (chrome ? '.html' : '.mjs'));
  writeFileSync(
    file,
    chrome
      ? `<!doctype html><body><script>${code}document.body.textContent = result;</script>`
      : code + 'console.log(result);',
  );
  return { label, file, runs: [] };
}

function run(file) {
  if (!chrome) return JSON.parse(execFileSync(process.execPath, [file], { encoding: 'utf8' }));
  const html = execFileSync(
    chrome,
    [
      '--headless',
      '--disable-background-networking',
      '--no-first-run',
      '--disable-extensions',
      '--user-data-dir=' + join(root, 'profile'),
      '--dump-dom',
      pathToFileURL(file).href,
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const result = html.match(/<body>(\{.*\})<\/body>/);
  if (!result) throw Error('The browser did not return benchmark results for ' + file);
  return JSON.parse(result[1]);
}

function median(values) {
  values.sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
}

try {
  const libs = packages.map(prepare);
  // Each library runs twice in each position, with the other two in both orders.
  for (let i = 0; i < libs.length; i++) {
    const order = [...libs.slice(i), ...libs.slice(0, i)];
    for (const lib of [...order, ...order.reverse()]) lib.runs.push(run(lib.file));
  }
  const rows = {};
  for (const name of Object.keys(libs[0].runs[0])) {
    rows[name] = Object.fromEntries(
      libs.map(({ label, runs }) => [
        label,
        Math.round(median(runs.map((run) => median(run[name])))),
      ]),
    );
  }
  console.log(
    chrome
      ? execFileSync(chrome, ['--version'], { encoding: 'utf8' }).trim()
      : 'Node.js ' + process.version,
  );
  console.log('Median ns per operation, lower is better (6 runs, 7 samples each)');
  console.table(rows);
} finally {
  rmSync(root, { recursive: true, force: true });
}
