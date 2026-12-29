import { type OnMount } from '@xmob/core';
import { createInjector, Injector, getCurrentInjector, inject } from '@xmob/core/di';
import { createModel, mountFetch, mountTimer } from '@xmob/core/model';
import { expect, test, vi } from 'vitest';

test('onMount runs in the live model scope and cleans up before its services', async () => {
  const log: string[] = [];
  class Service {
    ngOnDestroy() {
      log.push('service');
    }
  }
  class Model implements OnMount {
    service = inject.get(Service);
    constructor(readonly props: { id: string }) {}
    onMount(signal: AbortSignal) {
      expect(inject.get(Service)).toBe(this.service);
      expect(inject.get(Model)).toBe(this);
      expect(signal).toBe(inject.get(Injector).signal);
      log.push(this.props.id);
      return () => log.push('aborted ' + signal.aborted);
    }
    ngOnDestroy() {
      log.push('model');
    }
  }
  const parent = createInjector();
  const scope = createModel(
    Model,
    { id: 'initial' },
    { deferred: true, providers: [Service], injector: parent },
  );
  await Promise.resolve();
  expect(log).toEqual([]);
  scope.update({ id: 'ready' });
  scope.injector.activate();
  scope.injector.activate();
  await Promise.resolve();
  expect(getCurrentInjector()).toBeUndefined();
  expect(log).toEqual(['ready']);
  scope.update({ id: 'changed' });
  parent.destroy();
  scope.destroy();
  expect(log).toEqual(['ready', 'aborted true', 'model', 'service']);
});

test('a headless mount starts immediately and a late async disposer runs once', async () => {
  let finish!: () => void;
  const pending = new Promise<void>((done) => {
    finish = done;
  });
  const stopped = vi.fn();
  const started = vi.fn();
  class Model implements OnMount {
    async onMount() {
      started();
      await pending;
      return stopped;
    }
  }
  const scope = createModel(Model, {});
  expect(started).toHaveBeenCalledOnce();
  scope.destroy();
  expect(stopped).not.toHaveBeenCalled();
  finish();
  await pending;
  await Promise.resolve();
  scope.destroy();
  expect(stopped).toHaveBeenCalledOnce();
});

test('a rejected mount from cancellation leaves no unhandled rejection', async () => {
  class Model {
    async onMount(signal: AbortSignal) {
      await new Promise((_resolve, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
      );
    }
  }
  const scope = createModel(Model, {}, { deferred: true });
  scope.injector.activate();
  await Promise.resolve();
  scope.destroy();
  await Promise.resolve();
});

test('discarding or rolling back a staged scope starts no mount work', async () => {
  const start = vi.fn();
  class Model {
    constructor() {
      mountTimer(start);
      mountFetch(start);
    }
    onMount = start;
  }
  createModel(Model, {}, { deferred: true }).destroy();
  class Broken extends Model {
    constructor() {
      super();
      throw new Error('failed');
    }
  }
  expect(() => createModel(Broken, {}, { deferred: true })).toThrow('failed');
  await Promise.resolve();
  expect(start).not.toHaveBeenCalled();
});

test('a lazy shared service starts only for a committed consumer and follows the root lifetime', async () => {
  const start = vi.fn(
    async (_url: RequestInfo | URL, _options?: RequestInit) => new Response(),
  );
  class Service {
    constructor() {
      mountFetch((wrap) => wrap(start)('/feed'));
    }
  }
  class App {
    service = inject.get(Service);
  }
  const parent = createInjector([Service]);
  const prepare = () => createModel(App, {}, { injector: parent, deferred: true });
  prepare().destroy();
  await Promise.resolve();
  expect(start).not.toHaveBeenCalled();
  const first = prepare();
  const next = prepare();
  first.injector.activate();
  next.injector.activate();
  await Promise.resolve();
  expect(start).toHaveBeenCalledExactlyOnceWith('/feed', { signal: parent.signal });
  first.destroy();
  next.destroy();
  const signal = start.mock.calls[0][1]!.signal!;
  expect(signal.aborted).toBe(false);
  parent.destroy();
  expect(signal.aborted).toBe(true);
});

test.each(['init', 'request'] as const)(
  'automatic fetch composes %s cancellation with its model signal',
  async (source) => {
    const requests: AbortSignal[] = [];
    const request = vi.fn<typeof fetch>(
      (_url, options) =>
        new Promise((_resolve, reject) => {
          const signal = options!.signal!;
          requests.push(signal);
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        }),
    );
    const controller = new AbortController();
    const url = 'https://example.org/';
    const options = { signal: controller.signal, method: 'POST' };
    const input = new Request(url, options);
    class Model {
      constructor() {
        mountFetch((wrap) =>
          wrap(request)(
            source === 'init' ? url : input,
            source === 'init' ? options : undefined,
          ).then((r) => r.text()),
        );
      }
    }
    const prepare = () => {
      const scope = createModel(Model, {}, { deferred: true });
      scope.injector.activate();
      return scope;
    };
    const one = prepare();
    const two = prepare();
    await Promise.resolve();
    expect(requests).toHaveLength(2);
    expect(options.signal).toBe(controller.signal);
    expect(requests[0].aborted).toBe(false);
    one.destroy();
    expect(requests[0].aborted).toBe(true);
    expect(controller.signal.aborted).toBe(false);
    expect(requests[1].aborted).toBe(false);
    controller.abort(new Error('custom reason'));
    expect(requests[1].reason).toBe(controller.signal.reason);
    expect(two.injector.destroyed).toBe(false);
    two.destroy();
  },
);

test('intercepted calls outside staged scopes keep synchronous evaluation and original options', () => {
  const request = vi.fn(
    async (_url: RequestInfo | URL, _options?: RequestInit) => new Response(),
  );
  const timer = vi.fn();
  const init = { method: 'POST' };
  mountFetch((wrap) => wrap(request)('/now', init));
  mountTimer(timer);
  expect(timer).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledExactlyOnceWith('/now', init);
  expect(request.mock.calls[0][1]).toBe(init);
});

test('a failing mount aborts pending requests, clears timers and closes only its own scope', () => {
  const parent = createInjector();
  const task = vi.fn();
  const request = vi.fn<typeof fetch>(async () => new Response());
  class Model {
    constructor() {
      mountFetch((wrap) => wrap(request)('/data'));
      mountTimer(() => setInterval(task, 10), true);
    }
    onMount() {
      throw new Error('setup failed');
    }
  }
  vi.useFakeTimers();
  try {
    const scope = createModel(Model, {}, { deferred: true, injector: parent });
    expect(() => scope.injector.activate()).toThrow('setup failed');
    expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    expect(parent.destroyed).toBe(false);
  } finally {
    parent.destroy();
    vi.useRealTimers();
  }
});

test('a lazy model opened after mount owns intercepted fetch and timers until using exits', async () => {
  vi.useFakeTimers();
  using root = createInjector();
  try {
    let signal!: AbortSignal;
    const load = vi.fn<typeof fetch>(async (_url, init) => {
      signal = init!.signal!;
      return new Response();
    });
    class Dialog {
      constructor() {
        mountTimer(() => setInterval(() => {}, 1000), true);
        mountFetch((wrap) => wrap(load)('/form'));
      }
    }
    const create = root.run(() => inject.lazy(async () => Dialog));
    {
      using form = await create();
      expect(form).toBeInstanceOf(Dialog);
      expect(load).toHaveBeenCalledOnce();
      expect(signal.aborted).toBe(false);
      expect(vi.getTimerCount()).toBe(1);
    }
    expect(signal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    expect(root.destroyed).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});
