import { expect, test, vi } from 'vitest';
import { createInjector, inject, InjectionToken } from '@xmob/core/di';
import { createModuleHost, type Microfrontend } from '@xmob/core/modules';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

test('same-ID loads share a connection, a canceled import never mounts over its replacement', async () => {
  const host = createModuleHost();
  const first = deferred<Microfrontend>();
  const oldMount = vi.fn();
  const nextMount = vi.fn();
  const load = vi.fn(() => first.promise);
  const a = host.connect('files', load);
  expect(host.connect('files', load)).toBe(a);
  expect(load).toHaveBeenCalledOnce();
  a.disconnect();
  expect(await a.ready).toBe(false);
  const b = host.connect('files', () => ({ mount: nextMount }));
  expect(await b.ready).toBe(true);
  first.resolve({ mount: oldMount });
  await first.promise;
  a.disconnect();
  expect(oldMount).not.toHaveBeenCalled();
  expect(nextMount).toHaveBeenCalledOnce();
  expect(b.signal.aborted).toBe(false);
  host.destroy();
  expect(b.signal.aborted).toBe(true);
});

test('isolation, registration rollback and shared host services', async () => {
  const app = InjectionToken.shared<string>('example/v1/app');
  class Api {
    ngOnDestroy = vi.fn();
  }
  const root = createInjector([Api]);
  const api = root.get(Api);
  const host = createModuleHost(root);
  const live = new Set<string>();
  const load =
    (name: string, fail = false) =>
    () => ({
      providers: [{ provide: app, useValue: name }],
      mount({ onDestroy }: Parameters<Microfrontend['mount']>[0]) {
        expect(inject(Api)).toBe(api);
        const id = inject(InjectionToken.shared<string>('example/v1/app'));
        live.add(id);
        onDestroy(() => live.delete(id));
        if (fail) throw new Error('mount failed');
      },
    });

  await host.connect('a', load('a')).ready;
  await expect(host.connect('b', load('b', true)).ready).rejects.toThrow('mount failed');
  expect([...live]).toEqual(['a']);
  await host.connect('b', load('b')).ready;
  host.disconnect('a');
  expect([...live]).toEqual(['b']);
  host.destroy();
  expect(live.size).toBe(0);
  expect(api.ngOnDestroy).not.toHaveBeenCalled();
  root.destroy();
  expect(api.ngOnDestroy).toHaveBeenCalledOnce();
});

test('an initializer completing after disconnect still unmounts exactly once', async () => {
  const init = deferred<() => void>();
  const cleanup = vi.fn();
  const host = createModuleHost();
  const a = host.connect('pending', () => ({ mount: () => init.promise }));
  await Promise.resolve();
  host.disconnect('pending');
  expect(await a.ready).toBe(false);
  init.resolve(cleanup);
  await init.promise;
  host.destroy();
  expect(cleanup).toHaveBeenCalledOnce();
});

test('a module exposes its scoped API until disconnected and can be replaced', async () => {
  const api = new InjectionToken<number>('review API');
  const host = createModuleHost();
  const load = (version: number) => () => ({
    providers: [{ provide: api, useValue: version }],
    mount() {
      expect(inject(api)).toBe(version);
    },
  });
  const first = host.connect('review', load(1));
  await first.ready;
  expect(first.injector.get(api)).toBe(1);
  first.disconnect();
  expect(() => first.injector.get(api)).toThrow(/destroyed/);
  const second = host.connect('review', load(2));
  await second.ready;
  expect(second.injector.get(api)).toBe(2);
  host.destroy();
});

test('startup and rollback errors surface together and leave the slot reusable', async () => {
  const host = createModuleHost();
  const cleanup = vi.fn();
  const connection = host.connect('broken', () => ({
    mount({ onDestroy }) {
      onDestroy(cleanup);
      onDestroy(() => {
        throw new Error('cleanup');
      });
      throw new Error('mount');
    },
  }));
  await expect(connection.ready).rejects.toBeInstanceOf(AggregateError);
  expect(cleanup).toHaveBeenCalledOnce();
  await expect(host.connect('broken', () => ({ mount() {} })).ready).resolves.toBe(true);
  host.destroy();
});

test('a synchronous unmount runs before disposing services even on the next microtask', async () => {
  const log: string[] = [];
  class Service {
    ngOnDestroy() {
      log.push('service');
    }
  }
  const host = createModuleHost();
  const connection = host.connect('panel', () => ({
    providers: [Service],
    mount() {
      inject(Service);
      return () => log.push('ui');
    },
  }));
  await Promise.resolve();
  connection.disconnect();
  expect(log).toEqual(['ui', 'service']);
  host.destroy();
});

test('a late load failure after cancellation leaves the replacement connected', async () => {
  const host = createModuleHost();
  const pending = deferred<Microfrontend>();
  const old = host.connect('panel', () => pending.promise);
  host.disconnect('panel');
  const active = host.connect('panel', () => ({ mount() {} }));
  pending.reject(new Error('late network error'));
  expect(await old.ready).toBe(false);
  expect(await active.ready).toBe(true);
  expect(
    host.connect('panel', () => {
      throw new Error('unused');
    }),
  ).toBe(active);
  host.destroy();
});
