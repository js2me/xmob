import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build, createServer } from 'vite';
import { expect, test, vi } from 'vitest';

async function runExample(
  name: string,
  check: (document: Document) => Promise<void>,
  fixture?: string,
) {
  const result = await build({
    root: resolve('examples', name),
    logLevel: 'silent',
    esbuild: { jsxDev: false },
    define: { 'process.env.NODE_ENV': '"production"' },
    resolve: fixture
      ? { alias: { '../file-list': resolve('tests/fixtures', fixture + '.tsx') } }
      : undefined,
    build: {
      write: false,
      modulePreload: false,
      rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } },
    },
  });
  const built = Array.isArray(result) ? result[0] : result;
  if (!('output' in built)) throw new Error('No build output');
  const entry = built.output.find((chunk) => chunk.type === 'chunk' && chunk.isEntry);
  const html = built.output.find((chunk) => chunk.fileName === 'index.html');
  if (!entry || entry.type !== 'chunk' || html?.type !== 'asset')
    throw new Error('Missing entry');
  const modules = Object.keys(entry.modules).filter(
    (path) => entry.modules[path].renderedLength > 0,
  );
  expect(modules.some((path) => path.includes('/node_modules/mobx/'))).toBe(false);
  expect(modules.some((path) => path.endsWith('/core/dist/devtools.js'))).toBe(false);
  expect(entry.code).not.toContain('recordUntil');
  if (fixture === 'plain' || fixture === 'observer') {
    expect(
      modules.filter(
        (path) =>
          /\/(context|di|model|mount|modules|component|runtime)\.js$/.test(path) &&
          path.includes('/dist/'),
      ),
    ).toEqual([]);
  } else if (name !== 'modules') {
    expect(modules.some((path) => path.endsWith('/core/dist/model.js'))).toBe(true);
    expect(
      modules.filter(
        (path) => path.endsWith('/dist/runtime.js') && /\/(react|solid)\//.test(path),
      ),
    ).toEqual([expect.stringContaining('/' + name + '/dist/runtime.js')]);
  }
  const dom = new JSDOM(String(html.source), {
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  try {
    dom.window.eval(entry.code);
    await check(dom.window.document);
  } finally {
    dom.window.dispatchEvent(new dom.window.PageTransitionEvent('pagehide'));
    dom.window.close();
  }
}

test('Vite binds core component() to a complete server-rendered React tree', async () => {
  const server = await createServer({
    root: resolve('examples/react'),
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { FileList } = await server.ssrLoadModule(
      '/@fs/' + resolve('examples/file-list.tsx'),
    );
    const files = ['src/index.ts', 'README.md'];
    const html = renderToStaticMarkup(createElement(FileList, { files, framework: 'React' }));
    expect(html).toContain('<small>xmob / React</small>');
    expect(html).toContain('<output>2 of 2 remaining</output>');
    for (const file of files) expect(html).toContain('<code>' + file + '</code>');
  } finally {
    await server.close();
  }
});

test.each(['react', 'solid'])(
  'production %s example updates the DOM without manual observers',
  (framework) =>
    runExample(framework, async (document) => {
      const count = () => document.querySelector('output')?.textContent;
      const rows = () => document.querySelectorAll('li').length;
      const marks = () => document.querySelector('aside pre')?.textContent;
      const filter = () => document.querySelector('button')!;
      await vi.waitFor(() => expect(count()).toBe('5 of 5 remaining'));
      expect(marks()).toBe('');
      document.querySelector('input')!.click();
      await vi.waitFor(() => expect(count()).toBe('4 of 5 remaining'));
      expect(marks()).toBe('src/router.ts');
      filter().click();
      await vi.waitFor(() => expect(rows()).toBe(4));
      expect(filter().getAttribute('aria-pressed')).toBe('true');
      expect(marks()).toBe('src/router.ts');
      document.querySelector('input')!.click();
      await vi.waitFor(() => expect(rows()).toBe(3));
      expect(count()).toBe('3 of 5 remaining');
      expect(marks()).toBe('src/router.ts\nsrc/pages/review.tsx');
      filter().click();
      await vi.waitFor(() => expect(rows()).toBe(5));
      expect(document.querySelectorAll('input:checked')).toHaveLength(2);
      document.querySelector('input')!.click();
      await vi.waitFor(() => expect(marks()).toBe('src/pages/review.tsx'));
      expect(count()).toBe('4 of 5 remaining');
    }),
  15_000,
);

test(
  'a reconnected module resets local state and retains the parent service',
  () =>
    runExample('modules', async (document) => {
      const toggle = document.querySelector<HTMLButtonElement>('#toggle')!;
      const advance = document.querySelector<HTMLButtonElement>('#advance')!;
      const panel = document.querySelector('section')!;
      const total = () => document.querySelector('output')?.textContent;
      expect(total()).toBe('0');
      expect(panel.children).toHaveLength(0);
      advance.click();
      toggle.click();
      await vi.waitFor(() => expect(panel.textContent).toBe('0'));
      expect(toggle.textContent).toBe('Disconnect module');
      expect(total()).toBe('1');
      const old = panel.firstElementChild!;
      advance.click();
      expect(panel.textContent).toBe('1');
      expect(total()).toBe('2');
      toggle.click();
      expect(toggle.textContent).toBe('Connect module');
      expect(panel.children.length).toBe(0);
      advance.click();
      expect(old.textContent).toBe('1');
      toggle.click();
      await vi.waitFor(() => expect(panel.textContent).toBe('0'));
      expect(total()).toBe('3');
      advance.click();
      expect(panel.textContent).toBe('1');
      expect(total()).toBe('4');
    }),
  15_000,
);

for (const fixture of ['plain', 'observer']) {
  test.each(['react', 'solid'])(
    'production %s ' + fixture + ' view updates without model or DI code',
    (framework) =>
      runExample(
        framework,
        async (document) => {
          const count = () => document.querySelector('button')?.textContent;
          await vi.waitFor(() => expect(count()).toBe('0'));
          document.querySelector('button')!.click();
          await vi.waitFor(() => expect(count()).toBe('1'));
          if (fixture === 'plain') {
            expect(document.querySelector('h1')?.textContent).toBe('Review');
            expect(document.querySelector('h2')?.textContent).toBe('Changes');
            expect(document.querySelectorAll('li')).toHaveLength(1);
            expect(document.querySelector('p')?.textContent).toBe('Lin');
            expect(document.querySelector('span')?.textContent).toBe('Lin');
            expect(document.querySelector('output')?.textContent).toBe('done');
            document.querySelector('button')!.click();
            await vi.waitFor(() =>
              expect(document.querySelector('span')?.textContent).toBe('Lin,Lin'),
            );
            expect(document.querySelectorAll('li')).toHaveLength(2);
            expect(count()).toBe('2');
          }
        },
        fixture,
      ),
    15_000,
  );
}

test.each(['react', 'solid'])(
  'plain %s functions read the nearest model and update independently',
  (framework) =>
    runExample(
      framework,
      async (document) => {
        const labels = () =>
          Array.from(document.querySelectorAll('button'), (el) => el.textContent);
        const counts = () =>
          Array.from(document.querySelectorAll('span'), (el) => el.textContent);
        await vi.waitFor(() =>
          expect(labels()).toEqual([
            '- / a / 0',
            'a / nested / 0',
            '- / b / 0',
            'b / nested / 0',
          ]),
        );
        const buttons = document.querySelectorAll('button');
        expect(Array.from(buttons, (button) => button.dataset.scope)).toEqual([
          'local',
          'override',
          'local',
          'override',
        ]);
        buttons[1].click();
        buttons[2].click();
        buttons[2].click();
        await vi.waitFor(() =>
          expect(labels()).toEqual([
            '- / a / 0',
            'a / nested / 1',
            '- / b / 2',
            'b / nested / 0',
          ]),
        );
        expect(counts()).toEqual(['0', '1', '2', '0']);
      },
      'injected',
    ),
  15_000,
);
