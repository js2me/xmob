import { build } from 'esbuild';
import { expect, test, vi } from 'vitest';

type Runtime = typeof import('@xmob/routing') &
  typeof import('@xmob/queries') &
  typeof import('@xmob/core') &
  typeof import('@xmob/core/model') &
  typeof import('@xmob/core/modules');

async function bundle(minify: boolean): Promise<Runtime> {
  const result = await build({
    stdin: {
      contents: `
        export * from '@xmob/core';
        export * from '@xmob/queries';
        export * from '@xmob/routing';
        export * from '@xmob/core/model';
        export * from '@xmob/core/modules';
      `,
      resolveDir: process.cwd(),
    },
    bundle: true,
    format: 'esm',
    target: 'es2022',
    minify,
    write: false,
  });
  return import(
    'data:text/javascript;base64,' +
      Buffer.from(result.outputFiles[0].contents).toString('base64')
  );
}

test('separately bundled modules share tracking and scoped tokens, without sharing a root', async () => {
  const [shell, remote] = await Promise.all([bundle(false), bundle(true)]);
  expect(shell.Reaction).not.toBe(remote.Reaction);
  const workspace = shell.observable({
    id: 1,
    rows: new Map([['a', 1]]),
    selected: new Set<string>(),
  });
  const total = shell.computed(() => workspace.id + workspace.rows.get('a')!);
  const token = shell.inject.token.shared<typeof workspace>('example/v1/workspace');
  const root = shell.createInjector([{ provide: token, useValue: workspace }]);
  const host = shell.createModule(root);
  const relative = remote.observable.box(0);
  const events: number[] = [];
  const totals: number[] = [];
  const stop = shell.autorun(() => totals.push(total.get() + relative.get()));
  const load = () => ({
    mount() {
      const scope = remote.inject.get(remote.Injector);
      const state = remote.inject.get(
        remote.inject.token.shared<typeof workspace>('example/v1/workspace'),
      );
      expect(scope).not.toBe(root);
      expect(remote.isObservableProp(state, 'id')).toBe(true);
      expect(remote.isObservableMap(state.rows)).toBe(true);
      expect(remote.isObservableSet(state.selected)).toBe(true);
      expect(remote.isComputed(total)).toBe(true);
      expect(remote.observable(state)).toBe(workspace);
      expect(remote.toJS(total)).toBe(total.get());
      remote.autorun(() => {
        expect(remote.inject.get(remote.Injector)).toBe(scope);
        events.push(total.get());
      });
      return () => events.push(-1);
    },
  });
  try {
    const first = host.connect('files', load);
    expect(await first.ready).toBe(true);
    expect(remote.getCurrentInjector()).toBeUndefined();
    remote.runInAction(() => {
      workspace.id = 2;
      workspace.rows.set('a', 3);
      relative.set(10);
    });
    expect(totals).toEqual([2, 15]);
    expect(events).toEqual([2, 5]);
    first.disconnect();
    workspace.id++;
    expect(events).toEqual([2, 5, -1]);
    expect(await host.connect('files', load).ready).toBe(true);
    root.destroy();
    workspace.id++;
    expect(events).toEqual([2, 5, -1, 6, -1]);
    expect(totals).toEqual([2, 15, 16, 17]);
  } finally {
    stop();
    root.destroy();
  }
});

test('model preparation defers subscriptions declared by independently bundled services', async () => {
  const [shell, remote] = await Promise.all([bundle(false), bundle(true)]);
  const log: number[] = [];
  const count = shell.observable.box(1);
  class Service {
    constructor() {
      shell.autorun(() => log.push(count.get()));
    }
  }
  class Panel {
    shared = remote.inject.get(Service);
    constructor() {
      shell.autorun(() => {
        log.push(-count.get());
      });
    }
  }
  const parent = shell.createInjector([Service]);
  const prepare = () => remote.createModel(Panel, {}, { injector: parent, deferred: true });
  const first = prepare();
  first.destroy();
  const next = prepare();
  expect(next.model.shared).toBe(first.model.shared);
  count.set(2);
  expect(log).toEqual([]);
  next.injector.activate();
  expect(log).toEqual([2, -2]);
  next.destroy();
  count.set(3);
  parent.destroy();
  count.set(4);
  expect(log).toEqual([2, -2, 3]);
});

test('a separately built model can register work in its host and inject across mount', async () => {
  const [host, feature] = await Promise.all([bundle(false), bundle(true)]);
  const events: string[] = [];
  const shared = feature.inject.token.shared<string>('example/v1/name');
  const root = host.createInjector([{ provide: shared, useValue: 'Ada' }]);
  const local = feature.inject.token<string>('local');
  class Panel {
    constructor() {
      feature.mountFetch((wrap) =>
        wrap(async (_url, init) => {
          events.push('request ' + feature.inject.get(local));
          init?.signal?.addEventListener('abort', () => events.push('abort'));
          return new Response();
        })('/data'),
      );
    }
    onMount() {
      events.push('mount ' + feature.inject.get(shared));
      return () => events.push('stop');
    }
  }
  const panel = host.createModel(
    Panel,
    {},
    {
      deferred: true,
      injector: root,
      providers: [{ provide: local, useExisting: shared }],
    },
  );
  expect(panel.injector.parent).toBe(root);
  expect(events).toEqual([]);
  panel.injector.activate();
  expect(events).toEqual(['request Ada', 'mount Ada']);
  root.destroy();
  expect(events).toEqual(['request Ada', 'mount Ada', 'abort', 'stop']);
});

test('a remote can bind its own query token to the host cache and detach cleanly', async () => {
  const [shell, remote] = await Promise.all([bundle(false), bundle(true)]);
  const root = shell.createInjector();
  const client = root.get(shell.QUERY_CLIENT);
  const host = shell.createModule(root);
  const key = ['projects', 1];
  client.setQueryData(key, 'initial');
  const seen: string[] = [];
  const load = () => ({
    mount() {
      const item = remote.query({ key, fn: () => 'unused', staleTime: Infinity });
      remote.autorun(() => {
        seen.push(item.data!);
      });
    },
  });
  try {
    expect(shell.QUERY_CLIENT).not.toBe(remote.QUERY_CLIENT);
    const providers = [{ provide: remote.QUERY_CLIENT, useValue: client }];
    const first = host.connect('projects', load, providers);
    await first.ready;
    client.setQueryData(key, 'updated');
    first.disconnect();
    client.setQueryData(key, 'detached');
    client.setQueryData(key, 'reconnected');
    await host.connect('projects', load, providers).ready;
    expect(seen).toEqual(['initial', 'updated', 'reconnected']);
  } finally {
    root.destroy();
  }
});

test('a remote router shares the host history and releases it on module disconnect', async () => {
  const [shell, remote] = await Promise.all([bundle(false), bundle(true)]);
  const root = shell.createInjector();
  const history = shell.createMemoryHistory();
  const host = shell.createModule(root);
  const seen: string[] = [];
  try {
    const connection = host.connect('files', () => ({
      providers: [
        { provide: remote.ROUTER, useFactory: () => remote.createRouter({ history }) },
      ],
      async mount() {
        const router = remote.inject.get(remote.ROUTER);
        const file = router.route('/files/:id');
        remote.autorun(() => {
          if (file.params) seen.push(file.params.id);
        });
        await router.start();
      },
    }));
    expect(await connection.ready).toBe(true);
    await history.push('/files/1');
    connection.disconnect();
    await history.push('/files/2');
    expect(seen).toEqual(['1']);
    const next = shell.createRouter({ history });
    const files = next.route('/files/:id');
    await next.start();
    expect(files.params?.id).toBe('2');
    next.destroy();
  } finally {
    history.destroy();
    root.destroy();
  }
});

test('a remote query follows host navigation only while its model is mounted', async () => {
  const [host, remote] = await Promise.all([bundle(false), bundle(true)]);
  const router = host.createRouter();
  const project = router.route('/projects/:id');
  const requests: string[] = [];
  class Preview {
    item = remote.query(() => {
      const id = project.params?.id;
      if (!id) return null;
      return {
        key: ['project', id],
        fn() {
          requests.push(id);
          return id;
        },
      };
    });
  }
  const view = host.createModel(Preview, {}, { deferred: true });
  const waitFor = (id: string) =>
    host.when(() => view.model.item.data === id, { timeout: 1000 });
  try {
    await router.start();
    await project.open({ params: { id: '1' } });
    expect(requests).toEqual([]);
    view.injector.activate();
    await waitFor('1');
    await project.open({ params: { id: '2' } });
    await waitFor('2');
    view.destroy();
    await project.open({ params: { id: '3' } });
    expect(project.params?.id).toBe('3');
    expect(requests).toEqual(['1', '2']);
  } finally {
    view.destroy();
    router.destroy();
  }
});

test.each([
  { mode: 'development', minify: false },
  { mode: 'production', minify: true },
])('$mode bundle keeps errors and releases cancelled subscriptions', async ({ minify }) => {
  const api = await bundle(minify);
  const check = (code: number, message: string, run: () => unknown) =>
    expect(run).toThrow(
      new Error(
        minify
          ? `xmob #${code}`
          : `${message}\nhttps://js2me.github.io/xmob/errors/${code}.html`,
      ),
    );

  check(1, 'xmob() needs Vite', () => api.component(class {}, () => null));

  const n = api.observable.box(0);
  const stop = api.reaction(
    () => n.get(),
    (next) => n.set(next + 1),
  );
  try {
    check(2, 'Circular reaction', () => n.set(1));
  } finally {
    stop();
  }
  const recursive = api.computed((): number => recursive.get());
  check(3, 'Circular computed', () => recursive.get());
  const readOnly = api.observable({
    get value() {
      return n.get();
    },
  });
  check(4, 'No setter', () => Reflect.set(readOnly, 'value', 1));
  check(5, 'No observable', () => api.getAtom({}));
  const state = api.observable({ n: 1 });
  check(6, 'Already observable', () => api.extendObservable(state, { n: 2 }));

  class Service {}
  const circular = api.inject.token<number>('loop');
  const root = api.createInjector([
    Service,
    { provide: circular, useFactory: () => api.inject.get(circular) },
  ]);
  try {
    check(8, 'No context', () => api.inject.get(Service));
    root.get(Service);
    check(9, 'Already resolved Service', () => root.provide([Service]));
    check(10, 'Circular loop', () => root.get(circular));
    check(11, 'No provider data', () => root.get(api.inject.token('data')));
  } finally {
    root.destroy();
  }
  check(7, 'Already destroyed', () => root.get(Service));

  const released = vi.fn();
  api.onBecomeUnobserved(n, released);
  const pending = api.when(() => n.get() < 0);
  pending.cancel();
  await expect(pending).rejects.toThrow('WHEN_CANCELLED');
  expect(released).toHaveBeenCalledOnce();
});

test('production autorun logs only the error code and preserves error handlers', async () => {
  const api = await bundle(true);
  using log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const source = api.observable.box(false);
  const secret = new Error('private data');
  const onError = vi.fn();
  const read = vi.fn(() => {
    if (!source.get()) throw secret;
  });
  const stop = api.autorun(read, { name: 'private name' });
  const handled = api.autorun(read, { onError });
  try {
    source.set(true);
    expect(read).toHaveBeenCalledTimes(4);
    expect(onError).toHaveBeenCalledExactlyOnceWith(secret);
    expect(log.mock.calls).toEqual([['xmob #12']]);
  } finally {
    stop();
    handled();
  }
});

test('production core omits guide URLs and development diagnostics', async () => {
  const { outputFiles } = await build({
    entryPoints: ['@xmob/core'],
    bundle: true,
    format: 'esm',
    target: 'es2022',
    minify: true,
    write: false,
  });
  const source = outputFiles[0].text;
  expect(source).not.toContain('https://js2me.github.io/xmob/errors/');
  expect(source).not.toMatch(
    /Circular computed|No provider|Use action|Uncaught error in autorun/,
  );
});

test.each([false, true])(
  'a plain autorun keeps its handle and recovers after an error (minify=%s)',
  async (minify) => {
    const api = await bundle(minify);
    using log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const source = api.observable.box(0);
    const failure = Error('private detail');
    const events: number[] = [];
    const handles: import('@xmob/core').IReactionContext[] = [];
    const receivers: unknown[] = [];
    const stop = api.autorun(function (this: unknown, current) {
      handles.push(current);
      receivers.push(this);
      const n = source.get();
      if (n === 1) throw failure;
      if (n === 2) current.onCleanup(() => events.push(-n));
      events.push(n);
    });
    try {
      source.set(1);
      api.runInAction(() => source.set(2));
      source.set(3);
      expect(receivers).toEqual([undefined, undefined, undefined, undefined]);
      expect(new Set(handles).size).toBe(1);
      expect(events).toEqual([0, 2, -2, 3]);
      expect(log.mock.calls).toEqual(
        minify ? [['xmob #12']] : [['Uncaught error in autorun', '', failure]],
      );
    } finally {
      stop();
    }
  },
);

test.each([false, true])(
  'a throwing logger releases a plain autorun and lets other readers run (minify=%s)',
  async (minify) => {
    const api = await bundle(minify);
    const failure = Error('logger failed');
    using log = vi.spyOn(console, 'error').mockImplementation(() => {
      throw failure;
    });
    const source = api.observable.box(0);
    const events: number[] = [];
    const stop = api.autorun(() => {
      if (source.get()) throw Error('view failed');
    });
    const sibling = api.autorun(() => events.push(source.get()));
    try {
      expect(() => source.set(1)).toThrow(failure);
      source.set(2);
      expect(events).toEqual([0, 1, 2]);
      expect(log).toHaveBeenCalledOnce();
    } finally {
      sibling();
      stop();
    }
  },
);

test('only development builds warn about writes outside actions', async () => {
  const [dev, prod] = await Promise.all([bundle(false), bundle(true)]);
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    dev.configure({ enforceActions: 'always' });
    prod.observable.box(0).set(1);
    expect(warning).not.toHaveBeenCalled();
    const value = dev.observable.box(0);
    prod.runInAction(() => value.set(1));
    expect(warning).not.toHaveBeenCalled();
    value.set(2);
    expect(warning).toHaveBeenCalledOnce();
  } finally {
    dev.configure({ enforceActions: 'never' });
    warning.mockRestore();
  }
});

test('independent bundles share computed updates across standalone and batched writes', async () => {
  const [host, remote] = await Promise.all([bundle(false), bundle(true)]);
  const input = host.observable.box(0);
  const parity = remote.computed(() => input.get() % 2);
  const label = host.computed(() => String(parity.get()));
  const log: (string | number)[] = [];
  const stops = [host, remote].map((api) => api.autorun(() => log.push(parity.get())));
  try {
    input.set(2);
    expect(log).toEqual([0, 0]);
    input.set(1);
    expect(log).toEqual([0, 0, 1, 1]);
    stops.push(host.autorun(() => log.push(label.get())));
    host.runInAction(() => {
      input.set(2);
      expect(label.get()).toBe('0');
    });
    expect(log).toEqual([0, 0, 1, 1, '1', 0, 0, '0']);
  } finally {
    stops.forEach((stop) => stop());
  }
});

test('a remote observation hook preserves the order of host subscribers', async () => {
  const [host, remote] = await Promise.all([bundle(false), bundle(true)]);
  const input = host.observable.box(false);
  const extra = remote.observable.box(0);
  const log: string[] = [];
  const stops: Array<() => void> = [];
  const resource = remote.createAtom('resource', () => {
    extra.set(1);
    stops.push(remote.autorun(() => log.push('new')));
  });
  const shared = host.computed(() => {
    const enabled = input.get();
    if (enabled) resource.reportObserved();
    return enabled;
  });
  try {
    stops.push(
      host.autorun(() => {
        if (shared.get()) {
          log.push('first');
          stops[1]();
        }
      }),
      host.autorun(() => {
        const enabled = shared.get();
        extra.get();
        if (enabled) log.push('second');
      }),
      remote.autorun(() => shared.get() && log.push('last')),
    );
    input.set(true);
    expect(log).toEqual(['first', 'last', 'new']);
  } finally {
    stops.forEach((stop) => stop());
  }
});

test('a host action shares the remote computed cache and releases it at the outer boundary', async () => {
  const [host, remote] = await Promise.all([bundle(false), bundle(true)]);
  const rows = host.observable.map({ avatar: 128 });
  const read = vi.fn(() => ({ size: rows.get('avatar') }));
  const images = remote.computed(read);
  const hook = vi.fn();
  host.onBecomeObserved(images, hook);
  host.onBecomeUnobserved(images, hook);
  const last = host.runInAction(() => {
    const first = images.get();
    expect(remote.transaction(() => images.get())).toBe(first);
    rows.set('avatar', 64);
    const next = remote.runInAction(() => images.get());
    expect(next.size).toBe(64);
    expect(images.get()).toBe(next);
    return next;
  });
  expect(host.isObservableProp(rows, 'avatar')).toBe(false);
  expect(read).toHaveBeenCalledTimes(2);
  expect(remote.runInAction(() => images.get())).not.toBe(last);
  expect(hook).not.toHaveBeenCalled();
});

test('independent bundles track fields and repeated set reads on a class instance', async () => {
  const [host, remote] = await Promise.all([bundle(false), bundle(true)]);
  class Queue {
    paths = host.observable.set<string>();
    constructor() {
      host.makeAutoObservable(this);
    }
    get pending() {
      return ['a', 'b'].filter((path) => !this.paths.has(path));
    }
  }
  const queue = new Queue();
  expect(remote.isComputedProp(queue, 'pending')).toBe(true);
  expect(remote.getAtom(queue, 'paths')).toBe(host.getAtom(queue, 'paths'));
  expect(remote.isObservable(Object.create(queue))).toBe(false);
  const seen: string[][] = [];
  const stop = remote.autorun(() => seen.push(queue.pending));
  remote.runInAction(() => {
    queue.paths.add('a');
    expect(queue.pending).toEqual(['b']);
    host.runInAction(() => queue.paths.add('b'));
  });
  queue.paths.delete('a');
  stop();
  queue.paths.clear();
  expect(seen).toEqual([['a', 'b'], [], ['a']]);
});

test('remote factories attach models to the host scope and share the host root', async () => {
  const [host, remote] = await Promise.all([bundle(false), bundle(true)]);
  using root = host.createInjector();
  const page = root.createChild();
  class Session {}
  class Form {
    session = remote.inject.singleton(Session);
    cart = remote.inject.get(Cart);
    owner = remote.inject.get(remote.Injector);
  }
  const constructed: number[] = [];
  class Cart {
    constructor(readonly id: number) {
      constructed.push(id);
    }
  }
  page.run(() => remote.inject.provide(Cart, 7));
  expect(constructed).toEqual([]);
  const cart = page.get(Cart);
  expect(cart.id).toBe(7);
  expect(page.run(() => remote.inject.scoped(Cart, 8))).toBe(cart);
  expect(constructed).toEqual([7]);
  const create = page.run(() => remote.inject.lazy(async () => Form));
  const form = await create();
  expect(form.owner.parent).toBe(page);
  expect(form.session).toBe(root.get(Session));
  expect(form.cart).toBe(cart);
  page.destroy();
  expect(form.owner.destroyed).toBe(true);
});
