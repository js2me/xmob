import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { act, createElement, StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';

// Run in the installed consumer. React 18 can replay the provider's effects
// after the child's useSyncExternalStore subscription has requested a render.
const server = await createServer({
  root: resolve('examples/react'),
  logLevel: 'silent',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
let dom, root, app;
try {
  const { FileList } = await server.ssrLoadModule('/@fs/' + resolve('examples/file-list.tsx'));
  const { Viewport } = await server.ssrLoadModule(
    '/@fs/' + resolve('examples/models/viewport.tsx'),
  );
  const { createApp } = await server.ssrLoadModule(
    '/@fs/' + resolve('examples/models/app.tsx'),
  );
  app = createApp('/api');
  const other = createApp('/other');
  try {
    assert.equal(renderToString(createElement(other.App)), '<span>/other</span>');
  } finally {
    other.destroy();
  }
  const page = createElement(
    StrictMode,
    null,
    createElement(FileList, {
      framework: 'React',
      files: ['index.ts'],
    }),
    createElement(app.App),
    createElement(Viewport, { id: 42 }),
  );
  dom = new JSDOM('<main>' + renderToString(page) + '</main>');
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { hydrateRoot } = await import('react-dom/client');
  const container = document.querySelector('main');
  const count = container.querySelector('output');
  assert.equal(count.textContent, '1 of 1 remaining');
  assert.equal(container.querySelector(':scope > span').textContent, '/api');
  assert.equal(container.lastElementChild.textContent, '#42…');
  const errors = [];
  await act(async () => {
    root = hydrateRoot(container, page, { onRecoverableError: (error) => errors.push(error) });
  });
  await act(async () => container.querySelector('input').click());
  assert.deepEqual(errors, []);
  assert.equal(container.querySelector('output'), count);
  assert.equal(count.textContent, '0 of 1 remaining');
  assert.equal(container.lastElementChild.textContent, `#42 · ${window.innerWidth}px`);
  console.log('Hydration passed');
} finally {
  await act(async () => root?.unmount());
  app?.destroy();
  dom?.window.close();
  await server.close();
}
