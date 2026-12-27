import { createInjector } from '@xmob/core';
import { HTTP_CLIENT, HttpClient } from '@xmob/queries-api';
import { api, type User } from './dist/index.ts';

// Use an in-memory server so the example also works offline.
const user: User = { id: 1, name: 'Ada' };
const http = new HttpClient({
  async fetch(_url, init) {
    if (init?.method === 'PATCH') user.name = JSON.parse(String(init.body)).name;
    return Response.json(user);
  },
});
const app = createInjector([{ provide: HTTP_CLIENT, useValue: http }]);
try {
  const { getUser, updateUser } = api.users;
  const detail = app.run(() => getUser.toQuery({ params: { id: 1 } }));
  const save = app.run(() => updateUser.toMutation({ invalidateEndpoints: 'by-tag' }));
  console.log((await detail.refetch()).name);
  await save.mutate({ id: 1, body: { name: 'Lin' } });
  console.log(detail.data?.name);
} finally {
  app.destroy();
}
