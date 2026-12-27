import { createQueryClient } from '@xmob/queries';
import { Endpoint, HttpClient } from '@xmob/queries-api';
import {
  captureEndpointRequestParams,
  captureInvalidations,
  mockEndpointRequest,
  mockEndpointRequestOnce,
  mockEndpointRequestSequence,
  mockHttpClientRequest,
  mockHttpClientRequestOnce,
  mockHttpClientRequestSequence,
  mswEndpointErrorResponse,
  mswEndpointHandler,
  mswPathPattern,
} from '@xmob/queries-api/testing';
import { setupServer } from 'msw/node';
import { afterEach, expect, onTestFinished, test, vi } from 'vitest';

afterEach(() => vi.restoreAllMocks());

function fixture() {
  const httpClient = new HttpClient({ baseUrl: 'https://users.test' });
  const client = createQueryClient();
  onTestFinished(() => client.destroy());
  const getUser = new Endpoint<{ id: number }, { id: number }, { message: string }>(
    { operationId: 'getUser', method: 'GET', path: '/users/{id}', tags: ['Users'] },
    { client, httpClient },
  );
  return { client, httpClient, getUser };
}

test('Vitest mocks cover calls, queries and mutations through the same request method', async () => {
  const { getUser, client } = fixture();
  const spy = mockEndpointRequestSequence(getUser, [
    { success: { id: 1 } },
    { error: { message: 'missing' }, status: 404 },
  ]);
  expect((await getUser({ id: 1 })).data).toEqual({ id: 1 });
  await expect(getUser.request({ id: 2 })).rejects.toMatchObject({
    status: 404,
    error: { message: 'missing' },
  });
  expect(spy).toHaveBeenCalledTimes(2);
  spy.mockRestore();
  const request = mockEndpointRequest(getUser, { success: { id: 3 } });
  mockEndpointRequestOnce(getUser, { success: { id: 4 } });
  const view = getUser.toQuery({ params: { id: 4 } });
  onTestFinished(() => view.destroy());
  expect(await view.refetch()).toEqual({ id: 4 });
  const invalidations = captureInvalidations(client);
  const mutation = getUser.toMutation({ invalidateEndpoints: 'by-tag' });
  onTestFinished(() => mutation.destroy());
  expect(await mutation.mutate({ id: 3 })).toEqual({ id: 3 });
  expect(invalidations.calls).toHaveLength(1);
  expect(invalidations.last).toBeTypeOf('function');
  expect(request).toHaveBeenCalledTimes(3);
  expect(view.data).toEqual({ id: 3 });
  invalidations.restore();
});

test('client mocks support fallback, one-shot and sequential responses and request capture', async () => {
  const { getUser, httpClient } = fixture();
  mockHttpClientRequest(httpClient, { success: { id: 9 } });
  mockHttpClientRequestOnce(httpClient, { success: { id: 2 } });
  mockHttpClientRequestSequence(httpClient, [
    { error: { message: 'offline' } },
    { success: { id: 3 } },
  ]);
  const params = captureEndpointRequestParams(getUser);
  expect((await getUser({ id: 2 })).data.id).toBe(2);
  await expect(getUser({ id: 1 })).rejects.toMatchObject({ status: 400 });
  expect((await getUser({ id: 3 })).data.id).toBe(3);
  expect((await getUser({ id: 4 })).data.id).toBe(9);
  expect(params.calls.map((input) => input.id)).toEqual([2, 1, 3, 4]);
  expect(params.last?.id).toBe(4);
  params.restore();
});

test('MSW matches the generated HTTP method and path and can return typed success or error', async () => {
  const { getUser } = fixture();
  expect(mswPathPattern(getUser)).toBe('https://users.test/users/:id');
  const server = setupServer(
    mswEndpointHandler(getUser, ({ params }) =>
      params.id === '404'
        ? mswEndpointErrorResponse(getUser, { message: 'missing' }, { status: 404 })
        : { id: Number(params.id) },
    ),
  );
  server.listen({ onUnhandledRequest: 'error' });
  onTestFinished(() => server.close());
  expect((await getUser({ id: 1 })).data).toEqual({ id: 1 });
  await expect(getUser({ id: 404 })).rejects.toMatchObject({
    status: 404,
    error: { message: 'missing' },
  });
});
