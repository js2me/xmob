import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { build } from 'vite';
import { expect, test, vi } from 'vitest';

async function runExample(name: string, check: (document: Document) => Promise<void>) {
  const result = await build({
    root: resolve('examples', name),
    logLevel: 'silent',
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
  const modules = Object.keys(entry.modules);
  expect(modules.some((path) => path.includes('/node_modules/mobx/'))).toBe(false);
  if (name === 'react') {
    expect(modules.some((path) => /\/(signals|di|modules)\.js$/.test(path))).toBe(false);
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

test.each(['react', 'solid'])(
  'production %s example updates the DOM without manual observers',
  (framework) =>
    runExample(framework, async (document) => {
      const count = () => document.querySelector('output')?.textContent;
      const rows = () => document.querySelectorAll('li').length;
      await vi.waitFor(() => expect(count()).toBe('5 remaining'));
      document.querySelector('input')!.click();
      await vi.waitFor(() => expect(count()).toBe('4 remaining'));
      document.querySelector('button')!.click();
      await vi.waitFor(() => expect(rows()).toBe(4));
      document.querySelector('input')!.click();
      await vi.waitFor(() => expect(rows()).toBe(3));
      expect(count()).toBe('3 remaining');
    }),
  15_000,
);

test(
  'a reconnected module resets local state and retains the parent service',
  () =>
    runExample('modules', async (document) => {
      const toggle = document.querySelector('input')!;
      const advance = document.querySelector('button')!;
      const panel = document.querySelector('section')!;
      advance.click();
      toggle.click();
      await vi.waitFor(() => expect(panel.textContent).toBe('Since connecting: 0'));
      const old = panel.firstElementChild!;
      advance.click();
      expect(panel.textContent).toBe('Since connecting: 1');
      toggle.click();
      expect(panel.children.length).toBe(0);
      advance.click();
      expect(old.textContent).toBe('Since connecting: 1');
      toggle.click();
      await vi.waitFor(() => expect(panel.textContent).toBe('Since connecting: 0'));
      expect(document.querySelector('output')?.textContent).toBe('Files reviewed: 3');
    }),
  15_000,
);
