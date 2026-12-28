import { createInjector, observable, runInAction } from '@xmob/core';
import { QUERY_CLIENT, type InfiniteData } from '@xmob/queries';
import {
  Endpoint,
  EndpointQueryClient,
  HttpClient,
  HTTP_CLIENT,
  invalidateEndpoints,
} from '@xmob/queries-api';
import { expect, expectTypeOf, onTestFinished, test, vi } from 'vitest';

interface User {
  id: number;
}
const meta = {
  operationId: 'getUser',
  method: 'GET',
  path: '/users/{id}',
  requiredParams: ['id'],
  tags: ['Users'],
  group: 'users',
  namespace: 'api',
};
const getUser = new Endpoint<{ id: number }, User>(meta);
const saveUser = new Endpoint<{ id: number; body: User }, User, { message: string }>({
  ...meta,
  operationId: 'saveUser',
  method: 'PATCH',
});

function scope(fetch: typeof globalThis.fetch, baseUrl = 'https://example.test') {
  const http = new HttpClient({ baseUrl, fetch });
  const root = createInjector([{ provide: HTTP_CLIENT, useValue: http }]);
  onTestFinished(() => root.destroy());
  return root;
}

test('an endpoint captures the active DI scope and shares reads only inside its cache', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) =>
    Response.json({ id: Number(String(url).split('/').at(-1)) }),
  );
  const first = scope(fetch);
  const second = scope(async () => Response.json({ id: 99 }));
  expect((await second.run(() => getUser({ id: 1 }))).data.id).toBe(99);
  const params = { id: 1 };
  const a = first.run(() => getUser.toQuery({ params, staleTime: Infinity }));
  const b = first.run(() => getUser.toQuery({ params, staleTime: Infinity }));
  const c = second.run(() => getUser.toQuery({ params, staleTime: Infinity }));
  await Promise.all([a.refetch(), b.refetch(), c.refetch()]);
  expect(fetch).toHaveBeenCalledOnce();
  expect(a.data).toBe(b.data);
  expect(a.data?.id).toBe(1);
  expect(c.data?.id).toBe(99);
  const client = first.get(QUERY_CLIENT);
  const key = first.run(() => getUser.toQueryKey(params));
  expect(client.getQueryData(key)).toBe(a.data);
  await second.run(() => a.refetch());
  expect(fetch).toHaveBeenCalledTimes(2);
  const manual = getUser.toQuery({ params, client }, { httpClient: first.get(HTTP_CLIENT) });
  onTestFinished(() => manual.destroy());
  await manual.refetch();
  expect(manual.data).toBe(a.data);
  expect(manual.data?.id).toBe(1);
  expect(() => getUser.toMutation()).toThrow('query client');
});

test('reactive params, async transformation, raw responses and imperative updates follow the current key', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) =>
    Response.json({ id: Number(String(url).split('/').at(-1)) }),
  );
  const root = scope(fetch);
  const id = observable.box<number | null>(null);
  const tenant = observable.box('a');
  const view = root.run(() =>
    getUser.toQuery({
      params: () => (id.get() == null ? null : { id: id.get()! }),
      uniqKey: () => tenant.get(),
      staleTime: Infinity,
      transform: async ({ data }) => 'user-' + data.id,
    }),
  );
  expectTypeOf(view.data).toEqualTypeOf<string | undefined>();
  expect(view.data).toBeUndefined();
  expect(fetch).not.toHaveBeenCalled();
  id.set(2);
  expect(await view.refetch()).toBe('user-2');
  expect(view.response?.data).toEqual({ id: 2 });
  expect(view.params).toEqual({ id: 2 });
  tenant.set('b');
  await view.refetch();
  expect(fetch).toHaveBeenCalledTimes(2);
  id.set(null);
  expect(view.data).toBeUndefined();
  expect(view.response).toBeNull();
  view.update({ params: { id: 3 }, enabled: false });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(await view.start({ id: 4 })).toBe('user-4');
  expect(view.response?.status).toBe(200);
  expect(view.params).toEqual({ id: 4 });
  expect(fetch).toHaveBeenCalledTimes(3);
  const lazy = root.run(() => getUser.toQuery());
  expect(lazy.isFetching).toBe(false);
  expect(await lazy.start({ id: 5 })).toEqual({ id: 5 });
});

test('start waits for an enclosing action and joins same-key requests without losing their responses', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) =>
    Response.json({ id: Number(String(url).split('/').at(-1)) }),
  );
  const app = scope(fetch);
  const view = app.run(() => getUser.toQuery({ params: { id: 1 } }));
  await view.refetch();
  expect(await runInAction(() => view.start({ id: 2 }))).toEqual({ id: 2 });
  expect(fetch).toHaveBeenCalledTimes(2);
  await Promise.all([view.refetch(), view.start({ id: 2 })]);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(view.response?.data).toEqual({ id: 2 });
});

test('a shared flight retained by another observer cannot overwrite the latest response', async () => {
  let resolve!: (res: Response) => void;
  const promise = new Promise<Response>((done) => (resolve = done));
  const root = scope(async (url) =>
    String(url).endsWith('/1') ? promise : Response.json({ id: 2 }),
  );
  const id = observable.box(1);
  const first = root.run(() => getUser.toQuery(() => ({ params: { id: id.get() } })));
  const second = root.run(() => getUser.toQuery({ params: { id: 1 } }));
  expect(first.isFetching).toBe(true);
  const pending = second.refetch();
  id.set(2);
  await first.refetch();
  resolve(Response.json({ id: 1 }));
  await pending;
  expect(second.data).toEqual({ id: 1 });
  expect(first.response?.data).toEqual({ id: 2 });
});

test('mutations invalidate matching active reads on success and support exact and filtered invalidation', async () => {
  let id = 1;
  const fetch = vi.fn<typeof globalThis.fetch>(async (_, init) => {
    if (init?.method === 'PATCH') {
      const next = JSON.parse(String(init.body)).id;
      if (!next) return Response.json({ message: 'bad' }, { status: 400 });
      id = next;
    }
    return Response.json({ id });
  });
  const root = scope(fetch);
  const read = root.run(() => getUser.toQuery({ params: { id: 1 }, staleTime: Infinity }));
  const success = vi.fn();
  const save = root.run(() =>
    saveUser.toMutation({
      invalidateEndpoints: { tag: 'Users' },
      onSuccess: success,
      transform: (response) => response.data.id,
    }),
  );
  expectTypeOf(save.data).toEqualTypeOf<number | undefined>();
  await read.refetch();
  await expect(save.mutate({ id: 1, body: { id: 0 } })).rejects.toMatchObject({ status: 400 });
  expect(success).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(await save.start({ id: 1, body: { id: 2 } })).toBe(2);
  expect(success).toHaveBeenCalledOnce();
  expect(read.data).toEqual({ id: 2 });
  expect(fetch).toHaveBeenCalledTimes(4);
  const client = root.get(QUERY_CLIENT);
  await invalidateEndpoints(client, { tag: 'Other' });
  await invalidateEndpoints(client, { endpoint: saveUser });
  await invalidateEndpoints(client, { namespace: 'other' });
  await root.run(() => getUser.invalidateQuery({ id: 2 }));
  expect(fetch).toHaveBeenCalledTimes(4);
  await invalidateEndpoints(client, {
    endpoint: [getUser],
    operationId: /^get/g,
    namespace: ['api'],
    group: 'users',
    predicate: ({ method }) => method === 'GET',
  });
  await root.run(() => getUser.invalidateQuery({ id: 1 }));
  expect(fetch).toHaveBeenCalledTimes(6);
  for (const mode of [true, 'by-tag', 'by-group'] as const) {
    const mutation = root.run(() => saveUser.toMutation({ invalidateEndpoints: mode }));
    await mutation.mutate({ id: 1, body: { id: ++id } });
    expect(read.data?.id).toBe(id);
  }
  expect(fetch).toHaveBeenCalledTimes(12);
});

test('page cursors merge separately from base filters and share endpoint invalidation', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) => {
    const params = new URL(String(url)).searchParams;
    return Response.json([params.get('filter') + ':' + params.get('offset')]);
  });
  const client = new EndpointQueryClient();
  onTestFinished(() => client.destroy());
  const list = new Endpoint<{ query?: { filter?: string; offset?: number } }, string[]>(
    {
      ...meta,
      path: '/users',
      operationId: 'listUsers',
      requiredParams: [],
    },
    { client, httpClient: new HttpClient({ baseUrl: 'https://test.local', fetch }) },
  );
  const params = { query: { filter: 'a' } };
  const pages = list.toInfiniteQuery({
    params,
    mergePageParam: 'query',
    initialPageParam: { offset: 0 },
    getNextPageParam: (_last, _, cursor) =>
      cursor.offset < 1 ? { offset: cursor.offset + 1 } : null,
  });
  onTestFinished(() => pages.destroy());
  expectTypeOf(pages.data).toEqualTypeOf<
    InfiniteData<string[], { offset: number }> | undefined
  >();
  await pages.refetch();
  await pages.fetchNextPage();
  expect(pages.data?.pages).toEqual([['a:0'], ['a:1']]);
  expect(params).toEqual({ query: { filter: 'a' } });
  expect(pages.hasNextPage).toBe(false);
  expect(client.getQueryData(list.toInfiniteQueryKey(params))).toBe(pages.data);
  expect(client.getQueryData(list.toQueryKey(params))).toBeUndefined();
  await client.invalidateEndpoints({ endpoint: list });
  expect(fetch).toHaveBeenCalledTimes(4);
  const other = list.toInfiniteQuery({
    initialPageParam: 3,
    mergePageParam: (params, offset) => ({ ...params, query: { filter: 'b', offset } }),
    getNextPageParam: () => null,
  });
  onTestFinished(() => other.destroy());
  expect((await other.refetch()).pages).toEqual([['b:3']]);
});

test('page parameters can supply a required query without separate filters', async () => {
  const list = new Endpoint<{ query: { offset: number } }, number>({
    operationId: 'list',
    method: 'GET',
    path: '/users',
    requiredParams: ['query'],
  });
  const root = scope(async (url) =>
    Response.json(Number(new URL(String(url)).searchParams.get('offset'))),
  );
  const view = root.run(() =>
    list.toInfiniteQuery({
      initialPageParam: { offset: 3 },
      mergePageParam: 'query',
      getNextPageParam: () => null,
    }),
  );
  expect((await view.refetch()).pages).toEqual([3]);
});

test('request signals compose with cache and scope cancellation without entering query keys', async () => {
  const signals: AbortSignal[] = [];
  const root = scope(async (_, init) => {
    const signal = init!.signal!;
    signals.push(signal);
    return new Promise((_, reject) =>
      signal.addEventListener('abort', () => reject(signal.reason)),
    );
  });
  const external = new AbortController();
  const params = {
    id: 1,
    requestParams: { signal: external.signal, headers: { Authorization: 'secret' } },
  };
  expect(getUser.toQueryKey(params)).toEqual(getUser.toQueryKey({ id: 1 }));
  const query = root.run(() => getUser.toQuery({ params }));
  const first = query.refetch();
  external.abort();
  await expect(first).rejects.toMatchObject({ name: 'AbortError' });
  expect(signals[0].aborted).toBe(true);
  const next = query.start({ id: 2 });
  const mutation = root.run(() => saveUser.toMutation());
  const write = mutation.mutate({ id: 1, body: { id: 2 } });
  root.destroy();
  await expect(next).rejects.toMatchObject({ name: 'AbortError' });
  await expect(write).rejects.toMatchObject({ name: 'AbortError' });
  expect(signals).toHaveLength(3);
  expect(signals.every((s) => s.aborted)).toBe(true);
});

test('raw results, transformations and explicit cache variants stay type-safe', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ id: 1 }));
  const app = scope(fetch);
  const params = { id: 1 };
  const transform = ({ data }: { data: User }) => String(data.id);
  const [raw, name, duplicate, flag] = app.run(
    () =>
      [
        getUser.toQuery({ params, staleTime: Infinity }),
        getUser.toQuery({ params, transform, staleTime: Infinity }),
        getUser.toQuery({ params, transform, staleTime: Infinity }),
        getUser.toQuery({
          params,
          transform: ({ data }) => data.id > 0,
          uniqKey: 'flag',
          staleTime: Infinity,
        }),
      ] as const,
  );
  await Promise.all([raw.refetch(), name.refetch(), duplicate.refetch(), flag.refetch()]);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(raw.data).toEqual({ id: 1 });
  expect(name.data).toBe('1');
  expect(duplicate.data).toBe('1');
  expect(flag.data).toBe(true);
  expect(
    app.get(QUERY_CLIENT).getQueryData(app.run(() => getUser.toQueryKey(params, 'flag'))),
  ).toBe(true);
  await app.run(() => getUser.invalidateQuery(params));
  expect(fetch).toHaveBeenCalledTimes(5);
  await app.run(() => getUser.invalidateQuery(params, { uniqKey: 'flag' }));
  expect(fetch).toHaveBeenCalledTimes(6);
});

test('tag shortcuts keep unnamed operations separate from named APIs', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ id: 1 }));
  const app = scope(fetch);
  const other = new Endpoint<{ id: number }, User>({ ...meta, namespace: undefined });
  const read = app.run(() => getUser.toQuery({ params: { id: 1 } }));
  await read.refetch();
  const save = app.run(() => other.toMutation({ invalidateEndpoints: 'by-tag' }));
  await save.mutate({ id: 1 });
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('explicit HTTP and cache overrides bypass default providers', async () => {
  const unexpected = vi.fn(() => {
    throw new Error('default provider');
  });
  const root = createInjector([
    { provide: HTTP_CLIENT, useFactory: unexpected },
    { provide: QUERY_CLIENT, useFactory: unexpected },
  ]);
  const client = new EndpointQueryClient();
  onTestFinished(() => {
    root.destroy();
    client.destroy();
  });
  const httpClient = new HttpClient({ fetch: async () => Response.json({ id: 6 }) });
  const options = { queryClient: client, httpClient };
  const view = root.run(() => getUser.toQuery({ ...options, params: { id: 6 } }));
  const save = root.run(() => saveUser.toMutation(options));
  await view.refetch();
  await save.mutate({ id: 6, body: { id: 6 } });
  expect(view.data).toEqual(save.data);
  expect(unexpected).not.toHaveBeenCalled();
});

test('cache keys include data-bearing headers and omit credentials, signals and undefined values', () => {
  const read = new Endpoint<
    { id: number; headers: Record<string, string>; query?: { search?: string } },
    User
  >(meta);
  const input = {
    id: 1,
    headers: {
      'X-Org': 'team-a',
      'X-Api-Key': 'secret',
      Authorization: 'Bearer secret',
      cookie: 'secret',
    },
  };
  const key = read.toQueryKey({
    ...input,
    requestParams: { signal: new AbortController().signal },
    query: { search: undefined },
  });
  expect(JSON.stringify(key)).not.toContain('secret');
  expect(key).toEqual(read.toQueryKey({ id: 1, headers: { 'X-Org': 'team-a' }, query: {} }));
  expect(key).not.toEqual(
    read.toQueryKey({ id: 1, headers: { 'X-Org': 'team-b' }, query: {} }),
  );
});
