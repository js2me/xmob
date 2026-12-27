# Generating an API client

`@xmob/queries-api` turns OpenAPI or Swagger operations into typed functions. Call a function for a single HTTP response, or use its factories for [cached queries, pagination and mutations](queries.md).

## Install and generate

Use Node.js 24 for the CLI. `@xmob/core` installs `xmob`. Install the generator in the project where you run it.

```sh
pnpm add @xmob/core @xmob/queries @xmob/queries-api
pnpm add -D swagger-typescript-api
```

Save [the example specification](../examples/queries-api/openapi.yaml) as `openapi.yaml` and create `api-codegen.config.ts` alongside it.

```ts
import { defineConfig } from '@xmob/queries-api/cli';

export default defineConfig({
  input: './openapi.yaml',
  output: './src/api',
  groupBy: 'tag',
  namespace: 'api',
});
```

```sh
pnpm exec xmob generate api
```

The command writes `src/api/index.ts`. It replaces this file only after generation succeeds and leaves other files alone. The CLI looks for `api-codegen.config.ts`, `.js`, `.mjs` or `.json`. Paths are relative to the config file. Use `--config` or `-c` for another location.

```sh
pnpm exec xmob generate api --config services/users/api.config.ts
pnpm exec xmob generate --help
```

## Use the generated endpoints

For the example schema, `getUser` takes a path parameter named `id`. The generator also groups query parameters into `query`, request bodies into `body` and header parameters into `headers`. Pass Fetch options such as `signal` in `requestParams`.

```ts
import { createInjector } from '@xmob/core';
import { HTTP_CLIENT, HttpClient } from '@xmob/queries-api';
import { api, type User } from './api';

const app = createInjector([
  { provide: HTTP_CLIENT, useValue: new HttpClient({ baseUrl: 'https://api.example.com' }) },
]);
const { getUser, updateUser } = api.users;

try {
  const response = await app.run(() => getUser({ id: 1 }));
  const user: User = response.data;
  console.log(response.status, user.name);

  const detail = app.run(() => getUser.toQuery({ params: { id: 1 } }));
  const save = app.run(() => updateUser.toMutation({ invalidateEndpoints: { tag: 'Users' } }));
  await detail.refetch();
  await save.mutate({ id: 1, body: { name: 'Lin' } });
  console.log(detail.data?.name);
} finally {
  app.destroy();
}
```

`getUser(params)` and `getUser.request(params)` return a promise of `HttpResponse`. Use `data`, `status`, `headers` or `originalResponse`. An unsuccessful HTTP status rejects with an `HttpResponse` containing `error`. Use `isHttpBadResponse(error, 404)` to distinguish it from transport and validation errors.

The HTTP client accepts `baseUrl`, `baseApiParams`, a custom `fetch` and an optional async `interceptor(params)` that returns request options. A request's `baseUrl` takes precedence over the client's URL and the generated server URL. Without a provider, direct calls use the platform's Fetch API.

## Reactive reads and writes

A model captures the HTTP client and the nearest `QUERY_CLIENT` when creating its views. They continue using that scope during refetches. Outside an injector, pass `client` or `queryClient` and optionally `httpClient` in the options. Destroy standalone views when finished.

```ts
import { getUser, updateUser } from './api';

export class Profile {
  constructor(readonly props: { id?: number }) {}

  name = getUser.toQuery({
    params: () => (this.props.id == null ? null : { id: this.props.id }),
    transform: ({ data }) => data.name,
    uniqKey: 'name',
  });

  save = updateUser.toMutation({ invalidateEndpoints: { tag: 'Users' } });
}
```

- Return `null`, `undefined` or `false` from `params` to detach the view. Use `enabled: false` to keep observing the cache without starting a request. `update(options)` patches view options. `start(params)` sets parameters and refetches.
- `transform` receives the full response and can return a promise. Its result becomes `data`. The view's `response` holds the latest raw response fetched by that view. A cache hit can supply `data` without a raw response.
- By default, each transform function has its own cache entry. Provide a stable `uniqKey` to share a result across equivalent transforms or to seed it during server rendering. Include the tenant ID if data is account-specific. The key can be a function of observable state. Keep keys JSON-compatible and credentials in transport settings. The key excludes `requestParams` other than the effective base URL.
- `invalidateEndpoints` runs after a successful mutation. Filter by `endpoint`, `operationId`, `namespace`, `group`, `tag` or `predicate`. Strings, arrays and regular expressions match names. Use `'by-tag'` or `'by-group'` for related operations in the same namespace. `true` prefers the group and falls back to tags.
- The shared client cancels abandoned reads. Destroying a mutation aborts its active writes. An explicit `requestParams.signal` can also cancel a request.

For server rendering, provide a separate injector per request. Seed its query client with `client.setQueryData(getUser.toQueryKey({ id: 1 }), user)` inside that scope. The view reads the snapshot during rendering and subscribes on commit. Use the same base URL and key on the browser and server.

## Load more pages

`toInfiniteQuery` uses [`infiniteQuery`](queries.md#load-pages). Base filters determine the cache key. Each page has its own cursor.

```ts
import { getUsers } from './api';

export class Directory {
  users = getUsers.toInfiniteQuery({
    initialPageParam: { offset: 0 },
    mergePageParam: 'query',
    getNextPageParam: (last, _, cursor) =>
      last.length ? { offset: cursor.offset + last.length } : null,
    maxPages: 5,
  });

  async loadMore() {
    if (this.users.hasNextPage) await this.users.fetchNextPage();
    return this.users.data?.pages.flat();
  }
}
```

Merge an object cursor into `'query'`, `'body'`, `'headers'` or the top-level `'params'`. For a primitive cursor, pass a function such as `(params, offset) => ({ ...params, query: { offset } })`. Use `toInfiniteQueryKey` to seed paginated data separately.

## Generator options

Use the same options with `defineConfig` or `generateApi`. The programmatic call resolves relative paths from its second argument, which defaults to the current directory. It returns the generated file path.

```ts
import { generateApi } from '@xmob/queries-api/cli';

await generateApi({
  input: 'https://api.example.com/openapi.json',
  output: './src/api',
  filterEndpoints: ({ raw }) => raw.tags?.includes('Users') ?? false,
  formatEndpointName: (name) => (name === 'patchUser' ? 'updateUser' : name),
});
```

| Option               | Behavior                                                                                           |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| `input`              | A local JSON or YAML file, an HTTP(S) URL or a specification object                                |
| `output`             | Directory for the generated `index.ts`                                                             |
| `groupBy: 'tag'`     | Groups by the first tag, with `other` for untagged operations                                      |
| `namespace`          | Adds an object of endpoints or groups, such as `api.users.getUser`. Named exports remain available |
| `filterEndpoints`    | Includes matching operation IDs using a string, list, RegExp or predicate over a parsed route      |
| `formatEndpointName` | Receives the generated name and parsed route. Return a unique TypeScript identifier                |
| `zodContracts: true` | Generates Zod contracts and validates parameters before sending and response data on success       |

For contracts, run `pnpm add zod@^4.6.7`. Generated clients without contracts do not import Zod. The [offline example](../examples/queries-api/main.ts) uses this option. Run `pnpm example:api` in the xmob repository to generate, type-check and execute it.

When moving from `mobx-tanstack-query-api`, switch the config import to `@xmob/queries-api/cli`, keep the options in this table and regenerate. Use xmob's `QUERY_CLIENT` and `HTTP_CLIENT` providers and seed the cache using the regenerated keys.

## Test endpoints

Install `vitest` and `msw` as dev dependencies to use `@xmob/queries-api/testing`.

```ts
import { mockEndpointRequestOnce } from '@xmob/queries-api/testing';
import { expect, test } from 'vitest';
import { getUser } from './api';

test('loads a user', async () => {
  const spy = mockEndpointRequestOnce(getUser, { success: { id: 1, name: 'Ada' } });
  try {
    expect((await getUser({ id: 1 })).data.name).toBe('Ada');
  } finally {
    spy.mockRestore();
  }
});
```

Use `mockEndpointRequestSequence` for retries, `captureEndpointRequestParams` for payloads and `captureInvalidations` for cache changes. To exercise Fetch, pass `mswEndpointHandler(getUser, ({ params }) => ({ id: Number(params.id), name: 'Ada' }))` to your MSW server. Use `mswEndpointErrorResponse` for unsuccessful responses.
