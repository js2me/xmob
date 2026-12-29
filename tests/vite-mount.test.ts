import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';
import { JSDOM } from 'jsdom';
import { renderToString as renderReact } from 'react-dom/server';
import solid from 'vite-plugin-solid';
import { build, createServer } from 'vite';
import { expect, test, vi } from 'vitest';

const entry = resolve('tests/fixtures/client.ts');

test.each(['react', 'solid'])(
  '%s hydrates full HTML, starts constructor work once and releases it on unmount',
  async (framework) => {
    const isReact = framework === 'react';
    const config = () => ({
      configFile: false as const,
      mode: 'production',
      logLevel: 'silent' as const,
      plugins: [xmob(), isReact ? react() : solid({ ssr: true })],
    });
    const server = await createServer({
      ...config(),
      server: { middlewareMode: true, hmr: false, watch: null },
      optimizeDeps: { noDiscovery: true },
    });
    let markup: string;
    let hydrationScript = '';
    try {
      const { view, events } = await server.ssrLoadModule(
        '/@fs/' + resolve('tests/fixtures/mounted.tsx'),
      );
      if (isReact) markup = renderReact(view());
      else {
        const { renderToString, generateHydrationScript } =
          await server.ssrLoadModule('solid-js/web');
        markup = renderToString(view);
        hydrationScript = generateHydrationScript();
      }
      await Promise.resolve();
      expect(markup).toMatch(/<output[^>]*>ready<\/output>/);
      expect(markup).toMatch(/<span[^>]*>#42…<\/span>/);
      expect(markup).toMatch(/<i[^>]*>loader parent one<\/i>/);
      expect(markup).toContain('waiting');
      expect(markup).not.toMatch(/<b[ >]/);
      expect(events).toEqual([]);
    } finally {
      await server.close();
    }

    const result = await build({
      ...config(),
      plugins: [
        ...config().plugins,
        {
          name: 'client-entry',
          resolveId(id) {
            if (id === entry) return id;
          },
          load(id) {
            if (id !== entry) return;
            return `import { view, events } from './mounted';
              export { events };
              ${
                isReact
                  ? "import {hydrateRoot} from 'react-dom/client'; export function start(el){ const app = hydrateRoot(el, view()); return () => app.unmount() }"
                  : "import {hydrate} from 'solid-js/web'; export function start(el){ return hydrate(view, el) }"
              }`;
          },
        },
      ],
      define: { 'process.env.NODE_ENV': '"production"' },
      esbuild: { jsxDev: false },
      build: { write: false, lib: { entry, name: 'app', formats: ['iife'] } },
    });
    const bundle = Array.isArray(result) ? result[0] : result;
    if (!('output' in bundle)) throw new Error('No build output');
    const dom = new JSDOM(hydrationScript + '<main>' + markup + '</main>', {
      runScripts: 'outside-only',
      pretendToBeVisual: true,
      url: 'https://example.org/',
    });
    const { window } = dom;
    const container = window.document.querySelector('main')!;
    const output = container.querySelector('output');
    const aside = container.querySelector('aside');
    const request = vi.fn(
      async (_input: RequestInfo | URL, _options?: RequestInit) => new Response('loaded'),
    );
    window.fetch = request;
    const timeout = vi.spyOn(window, 'setTimeout');
    const interval = vi.spyOn(window, 'setInterval');
    const cancel = vi.spyOn(window, 'clearTimeout');
    const stop = vi.spyOn(window, 'clearInterval');
    try {
      if (hydrationScript) window.eval(window.document.querySelector('script')!.textContent!);
      const app = window.eval(bundle.output[0].code + '\napp') as {
        events: string[];
        start(element: Element): () => void;
      };
      const unmount = app.start(container);
      await vi.waitFor(() => expect(output?.textContent).toBe('loaded'));
      expect(container.querySelector('output')).toBe(output);
      expect(container.querySelector('aside')).toBe(aside);
      expect(aside?.querySelector('output')?.textContent).toBe(`#42 · ${window.innerWidth}px`);
      expect(Array.from(aside!.querySelectorAll('b'), (item) => item.textContent)).toEqual([
        'inline',
        'text',
        'empty',
      ]);
      expect(app.events).toEqual(['mount ready', 'effect']);
      expect(window.fetch).toBe(request);
      expect(request).toHaveBeenCalledOnce();
      const [url, options] = request.mock.calls[0];
      expect(url).toBe('https://example.org/one');
      expect(options?.headers).toEqual({ accept: 'text/plain' });
      expect(options?.signal?.aborted).toBe(false);
      const timer = timeout.mock.calls.findIndex(([, delay]) => delay === 62_000);
      const poll = interval.mock.calls.findIndex(([, delay]) => delay === 61_000);
      expect(timer).toBeGreaterThanOrEqual(0);
      expect(poll).toBeGreaterThanOrEqual(0);
      unmount();
      expect(options?.signal?.aborted).toBe(true);
      expect(app.events).toEqual(['mount ready', 'effect', 'stopped']);
      expect(cancel).toHaveBeenCalledWith(timeout.mock.results[timer].value);
      expect(stop).toHaveBeenCalledWith(interval.mock.results[poll].value);
    } finally {
      window.close();
    }
  },
  15_000,
);
