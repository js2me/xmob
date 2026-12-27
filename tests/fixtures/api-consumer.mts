// Copied next to the generated client and checked by api-codegen.test.ts.
import assert from 'node:assert/strict';
import { createInjector } from '@xmob/core';
import { HttpClient, HTTP_CLIENT } from '@xmob/queries-api';
import { api, getUser, type User } from './index.ts';
const { updateUser, getUsers } = api.users;
assert.equal(getUser, api.users.getUser);
const params = { userId: 1, headers: { 'X-Org': 'a' } };
if (false) {
  // @ts-expect-error required header
  getUser({ userId: 1 });
  // @ts-expect-error wrong path type
  getUser({ ...params, userId: '1' });
  // @ts-expect-error required body
  updateUser({ userId: 1 });
  // @ts-expect-error wrong query type
  getUsers({ query: { offset: '0' } });
  // @ts-expect-error filtered endpoint
  api.ignored();
}

const user: User = { id: 1, profile: { name: 'Ada', manager: { name: 'Dev' } } };
let calls = 0;
const http = new HttpClient({
  async fetch(url, init) {
    calls++;
    const { pathname, searchParams } = new URL(String(url));
    if (pathname === '/v1/avatar') {
      assert.ok(init?.body instanceof FormData);
      const file = init.body.get('file');
      assert.ok(file instanceof Blob);
      return new Response(file, { headers: { 'Content-Type': 'application/octet-stream' } });
    }
    if (pathname === '/v1/users') {
      return Response.json(searchParams.get('offset') === '0' ? [user] : []);
    }
    if (pathname === '/v1/users/2') return Response.json({ id: 2, profile: { name: 42 } });
    if (pathname === '/v1/users/3') return new Response(null);
    assert.equal(pathname, '/v1/users/1');
    if (init?.method === 'PATCH') user.profile = JSON.parse(String(init.body)).profile;
    else assert.equal(new Headers(init?.headers).get('X-Org'), 'a');
    return Response.json(user);
  },
});
const app = createInjector([{ provide: HTTP_CLIENT, useValue: http }]);
try {
  const response = await app.run(() => getUser(params));
  const name: string = response.data.profile.name;
  const error: string | undefined = response.error?.message;
  assert.equal(name, 'Ada');
  assert.equal(error, undefined);
  await assert.rejects(
    app.run(() => getUser({ ...params, userId: 0.1 })),
    { name: 'ZodError' },
  );
  await assert.rejects(
    app.run(() => updateUser({ userId: 1, body: { ...user, profile: null! } })),
    { name: 'ZodError' },
  );
  assert.equal(calls, 1);
  await assert.rejects(
    app.run(() => getUser({ ...params, userId: 2 })),
    { name: 'ZodError' },
  );
  await assert.rejects(
    app.run(() => getUser({ ...params, userId: 3 })),
    { name: 'ZodError' },
  );

  const detail = app.run(() => getUser.toQuery({ params }));
  const save = app.run(() => updateUser.toMutation({ invalidateEndpoints: { tag: 'Users' } }));
  await detail.refetch();
  await save.mutate({ userId: 1, body: { id: 1, profile: { name: 'Lin' } } });
  assert.equal(detail.data?.profile.name, 'Lin');

  const pages = app.run(() =>
    getUsers.toInfiniteQuery({
      initialPageParam: { offset: 0 },
      mergePageParam: 'query',
      getNextPageParam: (last, _, cursor) =>
        last.length ? { offset: cursor.offset + 1 } : null,
    }),
  );
  await pages.refetch();
  await pages.fetchNextPage();
  assert.deepEqual(pages.data?.pages, [[user], []]);
  assert.equal(pages.hasNextPage, false);
  const file = new Blob(['avatar']);
  const uploaded = await app.run(() => api.other.upload({ body: { file } }));
  assert.equal(await uploaded.data.text(), 'avatar');
} finally {
  app.destroy();
}
