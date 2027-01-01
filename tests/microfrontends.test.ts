import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { build } from 'vite';
import { expect, test, vi } from 'vitest';

// Compile separately to exercise different renderers and two copies of the core.
async function application(framework: string, entry: string) {
  const result = await build({
    root: resolve('examples', framework),
    logLevel: 'silent',
    esbuild: { jsxDev: false },
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      write: false,
      lib: { entry: resolve('tests/fixtures', entry + '.tsx'), name: entry, formats: ['iife'] },
    },
  });
  const built = Array.isArray(result) ? result[0] : result;
  if (!('output' in built)) throw new Error('No build output');
  const bundle = built.output[0];
  if (bundle.type !== 'chunk') throw new Error('Missing widget');
  return bundle.code + '\n' + entry;
}

test('React and a removable Solid app share one mutable service and isolate local state', async () => {
  const [shell, feature] = await Promise.all([
    application('react', 'host'),
    application('solid', 'remote'),
  ]);
  const dom = new JSDOM('<main></main><aside id="remote"></aside>', {
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const { document } = dom.window;
  // A prior adapter may have registered this Solid runtime with a different graph.
  const legacy = { enabled: false, reactions: new Set() };
  Reflect.set(dom.window, Symbol.for('@xmob/solid/v1'), { get: () => legacy });
  const host = dom.window.eval(shell) as typeof import('./fixtures/host');
  const remote = dom.window.eval(feature) as typeof import('./fixtures/remote');
  const app = host.start(document.querySelector('main')!);
  const shared = () => document.querySelector<HTMLButtonElement>('main button')!;
  const panel = () => document.querySelector<HTMLButtonElement>('aside button')!;
  try {
    const first = app.connect('counter', () => remote);
    expect(await first.ready).toBe(true);
    expect(legacy.enabled).toBe(false);
    await vi.waitFor(() => expect(shared()?.textContent).toBe('0'));
    shared().click();
    expect(panel().textContent).toBe('1/0');
    panel().click();
    expect(panel().textContent).toBe('2/1');
    await vi.waitFor(() => expect(shared().textContent).toBe('2'));

    first.disconnect();
    first.disconnect();
    expect(remote.destroyed).toBe(1);
    expect(panel()).toBeNull();
    shared().click();
    await vi.waitFor(() => expect(shared().textContent).toBe('3'));
    expect(await app.connect('counter', () => remote).ready).toBe(true);
    expect(panel().textContent).toBe('3/0');
    app.destroy();
    expect(remote.destroyed).toBe(2);
    expect(document.querySelector('button')).toBeNull();
  } finally {
    app.destroy();
    dom.window.close();
  }
}, 15_000);
