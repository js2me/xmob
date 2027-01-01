# Generating an API client

`@xmob/queries-api` generates a TypeScript function for each operation in an OpenAPI or Swagger file. Call it directly for a single request. Use `toQuery` to [cache the result](queries.md) for multiple components.

## Generate a client from a file {#install-and-generate}

The `xmob` command comes with `@xmob/core` and runs on Node.js 24. Install the generator in the project that will run the command.

```sh
pnpm add @xmob/core @xmob/queries @xmob/queries-api
pnpm add -D swagger-typescript-api
```

Save the [sample schema](../examples/queries-api/openapi.yaml) as `openapi.yaml`. Next to it, create `api-codegen.config.ts` with the following settings, then run the generator.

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

The generator writes `getUsers`, `getUser` and `updateUser` to `src/api/index.ts`. If generation fails, the previous file stays intact. Other files in the directory remain untouched.

The CLI looks for `api-codegen.config` with a `.ts`, `.js`, `.mjs` or `.json` extension. It resolves paths relative to that file. Pass `--config` or `-c` to pick another config.

```sh
pnpm exec xmob generate api --config services/users/api.config.ts
pnpm exec xmob generate --help
```

## Calling generated functions {#use-the-generated-endpoints}

Pass path parameters such as `id` at the top level. Use `body` for the payload, `query` for URL parameters, `headers` for headers and `requestParams` for Fetch options such as `signal`. Replace `https://api.example.com` with your server URL.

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

Calling `getUser({ id: 1 })` sends `GET /users/1`. The call to `save.mutate` changes the name to `Lin` and the client reloads the profile.

`getUser(params)` and `getUser.request(params)` both return a promise for an `HttpResponse`. Read `data` for the response body, `status` and `headers` for HTTP metadata, and `originalResponse` for the original Fetch `Response`.

When the server returns an error status, `await getUser(params)` throws an `HttpResponse` with the error body in `error`. In `catch`, `isHttpBadResponse(error, 404)` distinguishes HTTP 404 from network and validation errors.

Without an `HTTP_CLIENT` provider, a direct call uses the platform’s `fetch`. Configure `HttpClient` to share `baseUrl`, `baseApiParams` or a custom `fetch`. An async `interceptor(params)` can return updated request options. The setting `requestParams.baseUrl` overrides both the client’s URL and the server URL in the schema.

## Reactive parameters and mutations {#reactive-reads-and-writes}

The `name` query in `Profile` loads the user’s name when `props.id` becomes available or changes. Queries and mutations keep the HTTP client and nearest `QUERY_CLIENT` they had at creation time, even on later refreshes. Outside an injector, pass `client` or `queryClient` and optionally `httpClient`. Call `destroy()` on each standalone query and mutation when you finish.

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

**When to fetch.** Returning `null`, `undefined` or `false` from `params` detaches the query from the cache entry. With `enabled: false` it keeps watching the entry but skips automatic loading. `update(options)` changes just the options you pass. `start(params)` sets parameters and fetches again.

**What gets cached.** The `transform` function receives the full response and can return a value or a promise. Here `name.data` holds just the name and `name.response` holds the last raw response this query fetched. A cache hit can supply the name before the query has its own response.

**Sharing a cache entry.** Each `transform` function normally has its own cache entry. Give equivalent transforms the same `uniqKey: 'name'` to reuse one entry and make the key predictable for SSR.

A function can derive the key from observable fields. Include all inputs that affect the result as JSON-compatible values. Of the `requestParams` options, only the effective base URL affects the key. Keep credentials in HTTP client settings.

**After a save.** A successful mutation runs `invalidateEndpoints`. You can filter by `endpoint`, `operationId`, `namespace`, `group`, `tag` or `predicate`. Match names with a string, array or regular expression. `'by-tag'` and `'by-group'` select related operations in the same namespace. `true` tries the group first, then tags. With `{ tag: 'Users' }`, the client marks entries for operations tagged `Users` as stale and refreshes active queries.

**Cancellation.** The client cancels reads when no one needs them. Destroying a mutation aborts its active requests. You can also supply `requestParams.signal`.

For SSR, use a separate injector per request. Populate the cache with `client.setQueryData(getUser.toQueryKey({ id: 1 }), user)`. The component reads the entry during rendering and subscribes on mount. Use the same base URL and key in the browser. A transformed result needs its own key.

## Pagination with `toInfiniteQuery` {#load-more-pages}

`toInfiniteQuery` builds on [`infiniteQuery`](queries.md#load-pages). All pages with the same filters share a cache entry.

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

`mergePageParam: 'query'` merges the cursor object into the URL parameters. Other destinations are `'body'`, `'headers'` and the top-level `'params'`. For a numeric cursor, supply a function such as `(params, offset) => ({ ...params, query: { offset } })`. Use `toInfiniteQueryKey` when you put pages in the cache ahead of time.

The first request uses `offset=0`. Each subsequent request increases `offset` by the number of users returned. With `maxPages: 5`, loading page six makes `loadMore()` return the users from pages two through six.

## Generator options

`generateApi` accepts the same options as `defineConfig`. The result of `await generateApi(...)` is the path to the generated file. Pass a base directory as the second argument to resolve relative paths. It defaults to the current directory.

```ts
import { generateApi } from '@xmob/queries-api/cli';

await generateApi({
  input: 'https://api.example.com/openapi.json',
  output: './src/api',
  filterEndpoints: ({ raw }) => raw.tags?.includes('Users') ?? false,
  formatEndpointName: (name) => (name === 'patchUser' ? 'updateUser' : name),
});
```

| Option               | Behavior                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------- |
| `input`              | A local JSON or YAML file, an HTTP(S) URL or a specification object                                        |
| `output`             | Directory for the generated `index.ts`                                                                     |
| `groupBy: 'tag'`     | Use the first tag as the group name. Operations without a tag go in `other`.                               |
| `namespace`          | Expose groups or operations on an object such as `api.users.getUser`. Named imports still work.            |
| `filterEndpoints`    | Select operation IDs with a string, list or regular expression, or write a predicate for the parsed route. |
| `formatEndpointName` | Turn the suggested name and parsed route into a unique TypeScript identifier.                              |
| `zodContracts: true` | Generate Zod schemas to check parameters before sending and validate successful responses.                 |

If you enable `zodContracts`, install Zod with `pnpm add zod@^4.6.7`. The generated client only imports Zod in this mode. To try it without a backend, run `pnpm example:api` in the xmob repository. It generates the client, checks types and runs the [offline example](../examples/queries-api/main.ts).

Migrating from `mobx-tanstack-query-api`? Import the config from `@xmob/queries-api/cli`, keep the supported options above and regenerate the client. Register xmob’s `QUERY_CLIENT` and `HTTP_CLIENT` providers. Fill the cache with keys from the newly generated code.

## Test a request without a server {#test-endpoints}

Install `vitest` and `msw` as development dependencies. Use `@xmob/queries-api/testing` to test the client without contacting a real server.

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

Here `mockEndpointRequestOnce` makes the first call to `getUser` return a user named `Ada`. The `finally` block restores the original behavior even if the test fails.

For retries, set up a sequence with `mockEndpointRequestSequence`. Inspect sent data with `captureEndpointRequestParams` and calls to `invalidateQueries` with `captureInvalidations`.

To exercise `fetch` itself, give your MSW server `mswEndpointHandler(getUser, ({ params }) => ({ id: Number(params.id), name: 'Ada' }))`. Use `mswEndpointErrorResponse` to simulate an HTTP error.
