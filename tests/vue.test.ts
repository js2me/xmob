import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vue from '@vitejs/plugin-vue';
import * as core from '@xmob/core';
import { observable, onBecomeObserved, onBecomeUnobserved, runInAction } from '@xmob/core';
import xmob from '@xmob/vite-plugin';
import { computed, watch, watchEffect } from '@xmob/vue';
import { JSDOM } from 'jsdom';
import { build, createServer } from 'vite';
import { expect, onTestFinished, test, vi } from 'vitest';
import { createSSRApp, effectScope, nextTick, reactive, ref } from 'vue';
import { renderToString } from 'vue/server-renderer';

const fixture = '/tests/fixtures/vue-counter.vue';
const counter = () =>
  observable({
    count: 1,
    rows: [{ title: 'a' }],
    get total() {
      return this.rows.length;
    },
  });

test('Vite dev binds the compiled SFC and server rendering never subscribes', async () => {
  const server = await createServer({
    configFile: false,
    logLevel: 'silent',
    cacheDir: 'node_modules/.vite/vue-test',
    plugins: [xmob(), vue()],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const client = await server.environments.client.transformRequest(fixture);
    expect(client?.code).toContain('bindComponent');
    expect(client?.code).toContain('virtual:xmob/vue');
    const { default: Counter } = await server.ssrLoadModule(fixture);
    const store = counter();
    const observed = vi.fn();
    onBecomeObserved(store, 'count', observed);
    const html = await renderToString(createSSRApp(Counter, { store }));
    expect(html).toContain('<button>2</button>');
    expect(html).toContain('<output>0 / a / 1</output>');
    expect(observed).not.toHaveBeenCalled();
  } finally {
    await server.close();
  }
});

test.each(['development', 'production'])(
  'a %s SFC updates its template and Vue computations, then releases all reads',
  async (mode) => {
    vi.stubEnv('NODE_ENV', mode);
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });
    const result = await build({
      configFile: false,
      logLevel: 'silent',
      plugins: [vue(), xmob()],
      build: {
        write: false,
        lib: { entry: resolve('.' + fixture), name: 'Counter', formats: ['iife'] },
        rollupOptions: {
          external: ['vue', '@xmob/core'],
          output: { globals: { vue: 'Vue', '@xmob/core': 'core' } },
        },
      },
    });
    const built = Array.isArray(result) ? result[0] : result;
    if (!('output' in built)) throw new Error('Missing bundle');
    const dom = new JSDOM('', { runScripts: 'outside-only' });
    const { window } = dom;
    onTestFinished(() => window.close());
    window.core = core;
    window.eval(
      readFileSync(new URL(import.meta.resolve('vue/dist/vue.runtime.global.prod.js')), 'utf8'),
    );
    window.eval(built.output[0].code);
    expect(typeof window.Counter.render === 'function').toBe(mode === 'development');
    const { createApp, nextTick }: typeof import('vue') = window.Vue;
    const store = counter();
    const released = vi.fn();
    onBecomeUnobserved(store, 'count', released);
    onBecomeUnobserved(store.rows[0], 'title', released);
    onBecomeUnobserved(store, 'total', released);
    const app = createApp(window.Counter, { store });
    const host = window.document.createElement('div');
    app.mount(host);
    const [increment, multiply] = host.querySelectorAll('button');
    try {
      expect(increment.textContent).toBe('1');
      expect(multiply.textContent).toBe('2');
      increment.click();
      await nextTick();
      expect(increment.textContent).toBe('2');
      expect(multiply.textContent).toBe('4');
      expect(host.querySelector('output')?.textContent).toBe('1 / a / 1');
      multiply.click();
      runInAction(() => {
        store.count++;
        store.count++;
        store.rows[0].title = 'b';
        store.rows.push({ title: 'c' });
      });
      await nextTick();
      expect(increment.textContent).toBe('4');
      expect(multiply.textContent).toBe('12');
      expect(host.querySelector('output')?.textContent).toBe('2 / b / 2');
      expect(released).not.toHaveBeenCalled();
    } finally {
      app.unmount();
    }
    expect(released).toHaveBeenCalledTimes(3);
  },
);

test('Vue computed stays lazy, tracks conditional reads and respects the enclosing scope', () => {
  const store = observable({ a: 1, b: 2 });
  const chooseA = ref(true);
  const read = vi.fn(() => (chooseA.value ? store.a : store.b));
  const scope = effectScope();
  const selected = scope.run(() => computed({ get: read, set: (v) => (store.b = v) }))!;
  expect(read).not.toHaveBeenCalled();
  expect(selected.value).toBe(1);
  store.b++;
  expect(selected.value).toBe(1);
  expect(read).toHaveBeenCalledTimes(1);
  chooseA.value = false;
  expect(selected.value).toBe(3);
  selected.value = 5;
  expect(selected.value).toBe(5);
  const release = vi.fn();
  onBecomeUnobserved(store, 'b', release);
  scope.stop();
  expect(release).toHaveBeenCalledOnce();
  chooseA.value = true;
  expect(selected.value).toBe(1);
  expect(release).toHaveBeenCalledOnce();
});

test('deep watch follows observable collections to the requested depth and preserves Vue arrays', async () => {
  const store = counter();
  const nested = vi.fn();
  const rows = vi.fn();
  const stop = watch(() => store.rows, nested, { deep: true });
  const stopRows = watch(() => store.rows, rows, { deep: 1 });
  store.rows[0].title = 'new';
  await nextTick();
  expect(nested).toHaveBeenCalledWith(store.rows, store.rows, expect.any(Function));
  expect(rows).not.toHaveBeenCalled();
  store.rows.push({ title: 'last' });
  await nextTick();
  expect(nested).toHaveBeenCalledTimes(2);
  expect(rows).toHaveBeenCalledOnce();
  stop();
  stopRows();

  const list = reactive([1]);
  const changed = vi.fn();
  const stopList = watch(list, changed);
  list.push(2);
  await nextTick();
  expect(changed).toHaveBeenCalledOnce();
  stopList();
});

test('Vue watchers preserve batching, cleanup and stop handles', () => {
  const store = observable({ a: 1, b: 2 });
  const released = vi.fn();
  onBecomeUnobserved(store, 'a', released);
  const cleanup = vi.fn();
  const values: number[] = [];
  const handle = watchEffect(
    (onCleanup) => {
      values.push(store.a);
      onCleanup(cleanup);
    },
    { flush: 'sync' },
  );
  const changes = vi.fn();
  const stop = watch([() => store.a, () => store.b], changes, { flush: 'sync' });
  runInAction(() => {
    store.a++;
    store.a++;
  });
  expect(values).toEqual([1, 3]);
  expect(changes).toHaveBeenCalledWith([3, 2], [1, 2], expect.any(Function));
  store.b++;
  expect(changes).toHaveBeenCalledTimes(2);
  stop();
  handle.pause();
  store.a++;
  expect(values).toEqual([1, 3]);
  handle.resume();
  handle.stop();
  store.a++;
  expect(values).toEqual([1, 3, 4]);
  expect(cleanup).toHaveBeenCalledTimes(3);
  expect(changes).toHaveBeenCalledTimes(2);
  expect(released).toHaveBeenCalledOnce();
  watch(() => store.a, vi.fn(), { once: true, immediate: true });
  expect(released).toHaveBeenCalledTimes(2);
});
