import { globSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { translations } from '../docs/locales.ts';

// Type-check each fenced example as a separate module, with diagnostics at
// the original Markdown line. A leading filename lets two examples import each other.
const examples = new Map();
const solidJsx = '/** @jsxImportSource solid-js */';
let snippets = 0;
let shared = 0;
const pages = globSync(['*.md', 'api/*.md', 'errors/*.md'], { cwd: 'docs' });
// Keep named snippets and their relative imports local to each translation.
for (const dir of ['docs', ...Object.keys(translations).map((lang) => 'docs/' + lang)]) {
  const root = dir === 'docs' ? '..' : '../..';
  examples.set(
    resolve(dir, 'api.ts'),
    `export * from '${root}/examples/queries-api/dist/index.js';`,
  );
  for (const page of pages) {
    if (page === 'changelog.md') continue;
    const markdown = readFileSync(resolve(dir, page), 'utf8');
    for (const block of markdown.matchAll(/^```(tsx?)[^\n]*\n([\s\S]*?)^```$/gm)) {
      const [, lang, code] = block;
      const line = markdown.slice(0, block.index).split('\n').length;
      const name = code.match(/^\/\/ ([\w-]+\.tsx?)\n/)?.[1] ?? page + '.' + line + '.' + lang;
      const file = resolve(dir, name);
      if (examples.has(file)) throw new Error('Duplicate documentation example ' + name);
      const source = '\n'.repeat(line) + code;
      examples.set(file, page === 'solid.md' ? solidJsx + source : source);
      snippets++;
      // Shared JSX must also satisfy Solid's event and element types.
      if (
        lang === 'tsx' &&
        page !== 'solid.md' &&
        page !== 'react.md' &&
        !code.includes("from 'react-dom/")
      ) {
        examples.set(file + '.solid.tsx', solidJsx + source);
        shared++;
      }
    }
  }
}

const options = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  moduleDetection: ts.ModuleDetectionKind.Force,
  jsx: ts.JsxEmit.ReactJSX,
  strict: true,
  verbatimModuleSyntax: true,
  noEmit: true,
  allowImportingTsExtensions: true,
  skipLibCheck: true,
};
const host = ts.createCompilerHost(options);
const { readFile, fileExists } = host;
host.readFile = (file) => examples.get(file) ?? readFile(file);
host.fileExists = (file) => examples.has(file) || fileExists(file);
const program = ts.createProgram(
  [...examples.keys(), resolve('docusite.config.ts'), resolve('docs/vite.config.ts')],
  options,
  host,
);
const errors = ts.getPreEmitDiagnostics(program);
if (errors.length) {
  console.error(ts.formatDiagnosticsWithColorAndContext(errors, host));
  process.exitCode = 1;
} else {
  console.log(
    'Checked Docusite configuration and ' +
      snippets +
      ' TypeScript examples, including ' +
      shared +
      ' shared views in both JSX modes.',
  );
}
