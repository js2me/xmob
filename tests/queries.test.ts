import { autorun, configure, isObservable, makeAutoObservable, observable } from '@xmob/core';
import { createInjector } from '@xmob/core/di';
import { createModel } from '@xmob/core/model';
import { createModule } from '@xmob/core/modules';
import {
  BaseQueryClient,
  QUERY_CLIENT,
  createQueryClient,
  mutation,
  query,
  type Query,
  type QueryClient,
  type QueryContext,
} from '@xmob/queries';
import { afterEach, expect, expectTypeOf, onTestFinished, test, vi } from 'vitest';

function clientForTest() {
  const client = createQueryClient();
  onTestFinished(() => client.destroy());
  return client;
}

afterEach(() => {
  vi.useRealTimers();
});

test('static and reactive queries share one flight for equivalent keys and detach independently', async () => {
  const client = clientForTest();
  const load = vi.fn(
    ({ signal }: QueryContext) =>
      new Promise<number>(() => {
        expect(signal.aborted).toBe(false);
      }),
  );
  const left = query({ client, key: ['users', { page: 1, city: 'A' }], fn: load });
  const right = query(() => ({ client, key: ['users', { city: 'A', page: 1 }], fn: load }));
  expectTypeOf(left).toEqualTypeOf<Query<number>>();
  expectTypeOf(right).toEqualTypeOf<Query<number>>();
  expect(left.isLoading).toBe(true);
  expect(right.isFetching).toBe(true);
  expect(load).toHaveBeenCalledOnce();
  left.destroy();
  expect(load.mock.calls[0][0].signal.aborted).toBe(false);
  right.destroy();
  right.destroy();
  expect(load.mock.calls[0][0].signal.aborted).toBe(true);
  expect(client.getQueryState(['users', { page: 1, city: 'A' }])?.isFetching).toBe(false);
  await client.refetchQueries();
  expect(load).toHaveBeenCalledOnce();
});

test('A → B → A ignores obsolete results and errors even when the transport ignores abort', async () => {
  const client = clientForTest();
  const account = observable.box('A');
  const flights: {
    resolve: (s: string) => void;
    reject: (e: Error) => void;
    signal: AbortSignal;
  }[] = [];
  const avatar = query(() => ({
    client,
    key: ['avatar', account.get()],
    fn: ({ signal }) =>
      new Promise<string>((resolve, reject) => flights.push({ resolve, reject, signal })),
  }));
  await Promise.resolve();
  account.set('B');
  account.set('A');
  expect(flights.map((f) => f.signal.aborted)).toEqual([true, true, false]);
  const latest = avatar.refetch();
  flights[2].resolve('new');
  await expect(latest).resolves.toBe('new');
  flights[0].resolve('old');
  flights[1].reject(new Error('late'));
  await Promise.resolve();
  expect(avatar.data).toBe('new');
  expect(avatar.error).toBeNull();
  expect(client.getQueryData(['avatar', 'B'])).toBeUndefined();
  avatar.destroy();
});

test('a reactive configuration can pause, switch clients and feed other queries', async () => {
  const a = clientForTest();
  const b = clientForTest();
  const account = observable.box<QueryClient | null>(null, { deep: false });
  const enabled = observable.box(false);
  const fn = vi.fn(async () => 42);
  const item = query(() => {
    const client = account.get();
    return client && { client, key: ['item'], fn, enabled: enabled.get() };
  });
  expect(item.isLoading).toBe(false);
  a.setQueryData(['item'], 7);
  account.set(a);
  expect(item.data).toBe(7);
  await a.invalidateQueries();
  expect(fn).not.toHaveBeenCalled();
  enabled.set(true);
  expect(item.isLoading).toBe(false);
  expect(item.isFetching).toBe(true);
  await item.refetch();
  expect(item.data).toBe(42);
  expect(fn).toHaveBeenCalledOnce();
  account.set(b);
  expect(item.data).toBeUndefined();
  item.setData(9);
  expect(a.getQueryData(['item'])).toBe(42);
  expect(b.getQueryData(['item'])).toBe(9);
  account.set(null);
  expect(item.data).toBeUndefined();
  item.destroy();
  await expect(item.refetch()).rejects.toThrow('destroyed');
});

test('prefix, exact, predicate and single-query invalidation only reload enabled matches', async () => {
  const client = clientForTest();
  const tasks = [['users'], ['users', 1], ['users', 2], ['projects']].map((key) => {
    const fn = vi.fn(async () => 1);
    const view = query({ client, key, fn, staleTime: Infinity });
    return { view, fn };
  });
  const counts = () => tasks.map(({ fn }) => fn.mock.calls.length);
  await Promise.all(tasks.map((t) => t.view.refetch()));
  await tasks[0].view.invalidate();
  expect(counts()).toEqual([2, 1, 1, 1]);
  await client.invalidateQueries(['users']);
  expect(counts()).toEqual([3, 2, 2, 1]);
  await client.refetchQueries(['users'], { exact: true });
  expect(counts()).toEqual([4, 2, 2, 1]);
  await client.invalidateQueries(({ key }) => key[1] === 1);
  expect(counts()).toEqual([4, 3, 2, 1]);
  await client.invalidateQueries(['users'], { predicate: ({ key }) => key.length === 2 });
  expect(counts()).toEqual([4, 4, 3, 1]);
  tasks[1].view.destroy();
  await client.invalidateQueries();
  expect(counts()).toEqual([5, 4, 4, 2]);
  expect(client.getQueryState(['users', 1], Infinity)?.isStale).toBe(true);
  for (const { view } of tasks) view.destroy();
});

test('cancellation settles a hanging request immediately, preserving its previous snapshot', async () => {
  const client = clientForTest();
  const key = ['user'];
  client.setQueryData(key, 'cached');
  const fn = vi.fn(() => new Promise<string>(() => {}));
  const pending = client.fetchQuery({ key, fn });
  const joined = client.fetchQuery({ key, fn });
  expect(pending).toBe(joined);
  expect(fn).toHaveBeenCalledOnce();
  await client.cancelQueries(key);
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(client.getQueryState(key)).toMatchObject({
    data: 'cached',
    isFetching: false,
    error: null,
  });
});

test('manual updates reach all views and cannot be overwritten by older reads', async () => {
  const client = clientForTest();
  const key = ['users', 1];
  let finish!: (n: number) => void;
  const options = {
    client,
    key,
    fn: () =>
      new Promise<number>((resolve) => {
        finish = resolve;
      }),
  };
  const item = query(options);
  const second = query(options);
  const reads: (number | undefined)[] = [];
  const stop = autorun(() => reads.push(second.data));
  item.setData(1);
  item.setData((old) => (old ?? 0) + 1);
  finish(99);
  await Promise.resolve();
  expect(reads).toEqual([undefined, 1, 2]);
  expect(item.isSuccess).toBe(true);
  client.removeQueries(['users']);
  expect(item.data).toBeUndefined();
  expect(client.getQueryState(key)).toBeUndefined();
  client.setQueryData(key, 7);
  expect(item.data).toBe(7);
  client.clear();
  expect(second.data).toBeUndefined();
  stop();
  item.destroy();
  second.destroy();
});

test('staleTime and gcTime expire separately and resubscribing cancels collection', async () => {
  vi.useFakeTimers();
  const client = createQueryClient({
    defaultOptions: { queries: { staleTime: 100, gcTime: 200 } },
  });
  const fn = vi.fn(async () => 1);
  const key = ['count'];
  await client.prefetchQuery({ key, fn });
  const view = query({ client, key, fn });
  expect(fn).toHaveBeenCalledOnce();
  expect(view.isStale).toBe(false);
  vi.advanceTimersByTime(100);
  expect(view.isStale).toBe(true);
  view.destroy();
  vi.advanceTimersByTime(150);
  const next = query({ client, key, fn });
  await next.refetch();
  expect(fn).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(250);
  expect(client.getQueryData(key)).toBe(1);
  next.destroy();
  vi.advanceTimersByTime(200);
  expect(client.getQueryState(key)).toBeUndefined();
  client.destroy();
  expect(vi.getTimerCount()).toBe(0);
});

test('failed refresh keeps cached data, reports errors and allows retry', async () => {
  const client = clientForTest();
  const key = ['error'];
  const error = new Error('offline');
  const fn = vi
    .fn<() => string>()
    .mockImplementationOnce(() => {
      throw error;
    })
    .mockReturnValue('new');
  client.setQueryData(key, 'old');
  const view = query({ client, key, fn });
  await expect(view.refetch()).rejects.toBe(error);
  expect(view.isError).toBe(true);
  expect(view.data).toBe('old');
  expect(view.error).toBe(error);
  await view.refetch();
  expect(view.error).toBeNull();
  expect(view.data).toBe('new');
  view.destroy();
});

test('ordinary models read initialized constructor props and integrate with makeAutoObservable', async () => {
  class Detail {
    name = query(() => {
      const { id } = this.props;
      return { key: ['user', id], fn: async () => String(id) };
    });
    constructor(readonly props: { id: number }) {
      makeAutoObservable(this);
    }
  }
  const scope = createModel(Detail, { id: 1 });
  await Promise.resolve();
  await scope.model.name.refetch();
  expect(scope.model.name.data).toBe('1');
  scope.update({ id: 2 });
  await scope.model.name.refetch();
  expect(scope.model.name.data).toBe('2');
  scope.destroy();
});

test('microfrontends inherit, override or explicitly supply the client', async () => {
  class Custom extends BaseQueryClient {
    refresh() {
      return this.invalidateQueries(['projects']);
    }
    projects() {
      return this.getQueryData<number>(['projects']);
    }
  }
  const root = createInjector();
  const host = createModule(root);
  const shared = root.get(QUERY_CLIENT);
  const local = new Custom();
  const key = ['projects'];
  shared.setQueryData(key, 1);
  local.setQueryData(key, 2);
  const views: Query<number>[] = [];
  const load = () => ({
    mount() {
      views.push(query({ key, fn: () => 3, staleTime: Infinity }));
    },
  });
  const first = host.connect('shared', load);
  const second = host.connect('local', load, [
    { provide: QUERY_CLIENT, useFactory: () => local },
  ]);
  await Promise.all([first.ready, second.ready]);
  expect(views.map((q) => q.data)).toEqual([1, 2]);
  const explicit = second.injector.run(() =>
    query({ client: shared, key, fn: () => 4, staleTime: Infinity }),
  );
  expect(explicit.data).toBe(1);
  await local.refresh();
  expect(local.projects()).toBe(3);
  expect(explicit.data).toBe(1);
  second.disconnect();
  expect(local.projects()).toBeUndefined();
  expect(shared.getQueryData(key)).toBe(1);
  shared.setQueryData(key, 5);
  expect(views[0].data).toBe(5);
  expect(explicit.data).toBe(1);
  first.disconnect();
  root.destroy();
  expect(shared.getQueryData(key)).toBeUndefined();
  expect(() => query({ key, fn: () => 1 })).toThrow(/client/);
});

test('standalone class fields track properties made observable in the constructor', async () => {
  class Store {
    id = 1;
    project = query(() => {
      const id = this.id;
      return { client: this.client, key: ['project', id], fn: () => id };
    });
    constructor(readonly client: QueryClient) {
      makeAutoObservable(this);
    }
  }
  const store = new Store(clientForTest());
  const { refetch, destroy } = store.project;
  expect(await refetch()).toBe(1);
  store.id = 2;
  expect(await refetch()).toBe(2);
  expect(store.project.data).toBe(2);
  destroy();
});

test('client lifetimes work with structural implementations and reactive client selection', () => {
  const base = clientForTest();
  const client: QueryClient = {
    getQueryState: base.getQueryState.bind(base),
    getQueryData: base.getQueryData.bind(base),
    setQueryData: base.setQueryData.bind(base),
    subscribe: base.subscribe.bind(base),
    fetchQuery: base.fetchQuery.bind(base),
    prefetchQuery: base.prefetchQuery.bind(base),
    invalidateQueries: base.invalidateQueries.bind(base),
    refetchQueries: base.refetchQueries.bind(base),
    cancelQueries: base.cancelQueries.bind(base),
    removeQueries: base.removeQueries.bind(base),
    clear: base.clear.bind(base),
    destroy: base.destroy.bind(base),
  };
  const stop = vi.spyOn(client, 'subscribe');
  const scope = createInjector([{ provide: QUERY_CLIENT, useValue: client }]);
  const q = scope.run(() => query({ key: ['user'], fn: () => 1, enabled: false }));
  q.setData(9);
  expect(q.data).toBe(9);
  expect(stop).toHaveBeenCalledOnce();
  scope.destroy();
  client.setQueryData(['user'], 10);
  expect(q.data).toBe(9);
});

test('reactive option errors drop the old key and recover when the inputs are fixed', async () => {
  const client = clientForTest();
  const id = observable.box(1);
  const item = query(() => {
    if (!id.get()) throw new Error('Missing ID');
    const key = [id.get()];
    return { client, key, fn: () => key[0] };
  });
  await item.refetch();
  id.set(0);
  expect(item.isError).toBe(true);
  expect(item.error?.message).toBe('Missing ID');
  client.setQueryData([1], 99);
  expect(item.data).toBeUndefined();
  id.set(2);
  await expect(item.refetch()).resolves.toBe(2);
  item.destroy();
});

test('manual refresh is cancelled on scope disposal while a standalone prefetch can finish', async () => {
  const client = clientForTest();
  const key = ['pending'];
  const view = query({ client, key, fn: () => new Promise<number>(() => {}) });
  const pending = view.refetch();
  view.destroy();
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  let finish!: (value: number) => void;
  const prefetch = client.prefetchQuery({
    key,
    fn: () =>
      new Promise<number>((resolve) => {
        finish = resolve;
      }),
  });
  const other = query({ client, key, fn: () => 3 });
  other.destroy();
  finish(2);
  await prefetch;
  expect(client.getQueryData(key)).toBe(2);
});

test('query and mutation keep the original payload and publish in actions', async () => {
  const client = clientForTest();
  const payload = { items: [{ id: 1 }] };
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
  configure({ enforceActions: 'always' });
  try {
    const item = query(() => ({ client, key: ['item'], fn: () => payload }));
    const write = mutation((input: typeof payload) => input, { client });
    const stop = autorun(() => [item.data, write.data]);
    await item.refetch();
    await write.mutate(payload);
    expect(item.data).toBe(payload);
    expect(write.data).toBe(payload);
    expect(write.variables).toBe(payload);
    expect(isObservable(payload.items)).toBe(false);
    stop();
    write.destroy();
    item.destroy();
    expect(warning).not.toHaveBeenCalled();
  } finally {
    configure({ enforceActions: 'never' });
    warning.mockRestore();
  }
});
