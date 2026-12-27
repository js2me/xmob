import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { expect, test, vi } from 'vitest';

const catalog = readFileSync('docs/errors/index.md', 'utf8');

// Run the guide's standalone examples against the production core. The two
// labelled Vite configs on page 1 are type-checked by the documentation build.
async function runExample(contents: string) {
  const { outputFiles } = await build({
    stdin: { contents, loader: 'ts', resolveDir: process.cwd() },
    target: 'es2022',
    format: 'esm',
    bundle: true,
    minify: true,
    write: false,
  });
  return import(
    'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
  );
}

test.each([
  { code: 1, output: [] },
  { code: 2, output: [[2, 1]] },
  { code: 3, output: [[120], [60]] },
  { code: 4, output: [[25, 2500]] },
  { code: 5, output: [[true], ['first reader']] },
  { code: 6, output: [['Ada'], ['Grace']] },
  { code: 7, output: [[undefined]] },
  { code: 8, output: [['Ada']] },
  { code: 9, output: [[true], [true]] },
  { code: 10, output: [['/api/images']] },
  { code: 11, output: [['/api']] },
])('xmob $code has a working guide and both AI prompts', async ({ code, output }) => {
  const page = readFileSync(`docs/errors/${code}.md`, 'utf8');
  const url = `https://js2me.github.io/xmob/errors/${code}.html`;
  expect(catalog).toContain(`[\`xmob ${code}\`](${code}.md)`);
  const prompts = [...page.matchAll(/^```text \[(\w+)\]\n([\s\S]*?)^```$/gm)];
  expect(prompts.map(([, name]) => name)).toEqual(['Diagnose', 'Fix']);
  for (const [, name, text] of prompts) {
    expect(text).toContain(`${name} xmob ${code} `);
    expect(text).toContain(url);
  }

  const [reproduction, ...fixes] = [...page.matchAll(/^```ts\n([\s\S]*?)^```$/gm)].map(
    ([, text]) => text,
  );
  await expect(runExample(reproduction)).rejects.toThrow(new Error(`xmob ${code}\n${url}`));
  using log = vi.spyOn(console, 'log').mockImplementation(() => {});
  for (const fix of fixes) await runExample(fix);
  expect(log.mock.calls).toEqual(output);
});
