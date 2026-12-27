import {
  Endpoint,
  HttpClient,
  HttpResponse,
  isHttpBadResponse,
  isHttpResponse,
  type InferEndpointInput,
  type InferEndpointResponse,
} from '@xmob/queries-api';
import { expect, expectTypeOf, test, vi } from 'vitest';

test('HTTP requests encode path and query, merge headers and run the interceptor once', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () =>
    Response.json({ id: 1 }, { headers: { 'x-id': 'one' } }),
  );
  const httpClient = new HttpClient({
    baseUrl: 'https://test.local/v1/',
    baseApiParams: {
      headers: { 'X-Base': 'base', 'X-Org': 'default' },
      credentials: 'include',
    },
    async interceptor(params) {
      const headers = new Headers(params.headers);
      headers.set('Authorization', 'Bearer token');
      return { ...params, headers };
    },
    fetch,
  });
  type Input = {
    id: string;
    query: { tags: string[]; flag: boolean; empty?: string };
    headers: { 'X-Org': string };
  };
  type User = { id: number };
  const getUser = new Endpoint<Input, User, { message: string }>(
    {
      operationId: 'getUser',
      method: 'GET',
      path: '/users/{id}',
      baseUrl: 'https://unused.test',
    },
    { httpClient },
  );
  const params = {
    id: 'a/# b',
    query: { tags: ['a b', 'c&d'], flag: false, empty: undefined },
    headers: { 'X-Org': 'org' },
    requestParams: { headers: { 'x-org': 'override' } },
  };
  expectTypeOf<InferEndpointInput<typeof getUser>>().toMatchTypeOf<Input>();
  expectTypeOf<InferEndpointResponse<typeof getUser>>().toEqualTypeOf<
    HttpResponse<User, { message: string }>
  >();
  expect(getUser).toBeInstanceOf(Endpoint);
  expect(getUser).toBeInstanceOf(Function);
  expect(getUser.getPath(params)).toBe('/users/a%2F%23%20b');
  const url = 'https://test.local/v1/users/a%2F%23%20b?tags=a+b&tags=c%26d&flag=false';
  expect(getUser.getFullUrl(params)).toBe(url);
  const result = await getUser.bind(null, params)();
  expect(fetch).toHaveBeenCalledOnce();
  const [target, init] = fetch.mock.calls[0];
  expect(target).toBe(url);
  expect(init).toMatchObject({ method: 'GET', credentials: 'include' });
  const headers = new Headers(init?.headers);
  expect(headers.get('x-org')).toBe('override');
  expect(headers.get('x-base')).toBe('base');
  expect(headers.get('authorization')).toBe('Bearer token');
  expect(result.data).toEqual({ id: 1 });
  expect(result.headers.get('X-Id')).toBe('one');
  expect(getUser.checkResponse(result, 200)).toBe(true);
  expect(isHttpBadResponse(result)).toBe(false);
  expect(isHttpResponse(result, 201)).toBe(false);
  await getUser.request({ ...params, requestParams: { baseUrl: 'https://other.test' } });
  expect(fetch.mock.calls[1][0]).toBe(url.replace('test.local/v1', 'other.test'));
  await expect(getUser({ ...params, id: undefined! })).rejects.toThrow(
    'Missing path parameter',
  );
});

test('JSON, form, multipart, binary and text use native Fetch encodings', async () => {
  const bodies: Request[] = [];
  const http = new HttpClient({
    baseUrl: 'https://test.local',
    async fetch(input, init) {
      bodies.push(new Request(input, init));
      return new Response(null, { status: 204 });
    },
  });
  async function send(body: unknown, contentType?: string) {
    const result = await http.request({ method: 'POST', path: '/upload', body, contentType });
    expect(result.data).toBeUndefined();
    return bodies.at(-1)!;
  }
  const json = await send({ ok: true });
  expect(json.headers.get('content-type')).toBe('application/json');
  expect(await json.json()).toEqual({ ok: true });
  const url = await send({ page: 0, id: [1, 2] }, 'application/x-www-form-urlencoded');
  expect(await url.text()).toBe('page=0&id=1&id=2');
  const file = new Blob(['hello']);
  const form = await send({ id: 1, file }, 'multipart/form-data');
  expect(form.headers.get('content-type')).toMatch(/^multipart\/form-data; boundary=/);
  const data = await form.formData();
  expect(data.get('id')).toBe('1');
  expect(await (data.get('file') as File).text()).toBe('hello');
  const native = new FormData();
  native.set('field', 'value');
  expect((await (await send(native)).formData()).get('field')).toBe('value');
  expect(await (await send('raw', 'text/plain')).text()).toBe('raw');
  expect(await (await send(new Uint8Array([65]))).text()).toBe('A');
});

test('non-success responses retain their HTTP status and typed error body', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json({ message: 'missing' }, { status: 404 }))
    .mockResolvedValueOnce(
      new Response('gateway error', {
        status: 503,
        headers: { 'content-type': 'application/json' },
      }),
    )
    .mockResolvedValueOnce(new Response('plain'))
    .mockResolvedValueOnce(
      new Response('blob', { headers: { 'content-type': 'application/octet-stream' } }),
    )
    .mockResolvedValueOnce(new Response('not json'))
    .mockResolvedValueOnce(new Response('123'));
  const endpoint = new Endpoint<{}, string, { message: string }>(
    { operationId: 'read', method: 'GET', path: '/read' },
    { httpClient: new HttpClient({ fetch }) },
  );
  const error: unknown = await endpoint().catch((e) => e);
  expect(isHttpBadResponse(error, 404)).toBe(true);
  expect(error).toMatchObject({ data: null, error: { message: 'missing' }, status: 404 });
  await expect(endpoint()).rejects.toMatchObject({ error: 'gateway error', status: 503 });
  expect((await endpoint()).data).toBe('plain');
  expect((await endpoint()).data).toBeInstanceOf(Blob);
  await expect(endpoint({ requestParams: { format: 'json' } })).rejects.toThrow(SyntaxError);
  expect((await endpoint({ requestParams: { format: 'arrayBuffer' } })).data).toBeInstanceOf(
    ArrayBuffer,
  );
});
