# Generating an API client

Given an OpenAPI or Swagger file, `@xmob/queries-api` generates a TypeScript function for each operation. We’ll generate `getUser`, call it once to read an HTTP response, then use it in a model that [caches and refreshes the result](queries.md).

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

Look for `src/api/index.ts`. If generation fails, your last successful version stays in place. Other files in that directory are left alone.

The CLI looks for `api-codegen.config` with a `.ts`, `.js`, `.mjs` or `.json` extension. It resolves paths relative to that file. Pass `--config` or `-c` to pick another config.

```sh
pnpm exec xmob generate api --config services/users/api.config.ts
pnpm exec xmob generate --help
```

## Load and rename a user {#use-the-generated-endpoints}

The sample schema puts the user ID in the path, so you call `getUser({ id: 1 })`. The new name goes in `body`. Use `query` for URL parameters, `headers` for header parameters and `requestParams` for Fetch options such as `signal`. Replace `https://api.example.com` with your server URL.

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

Both `getUser(params)` and `getUser.request(params)` return a promise for an `HttpResponse`. Read `data` for the user, `status` and `headers` for HTTP details, or `originalResponse` for the Fetch response. An unsuccessful status rejects the promise with an `HttpResponse` carrying `error`. In a catch block, `isHttpBadResponse(error, 404)` distinguishes a missing user from a network or validation failure.

Without an `HTTP_CLIENT` provider, a direct call uses the platform’s `fetch`. Configure `HttpClient` to share `baseUrl`, `baseApiParams` or a custom `fetch`. An async `interceptor(params)` can return updated request options. A `baseUrl` on the request overrides both the client’s URL and the server URL in the schema.

## Follow the user ID in a model {#reactive-reads-and-writes}

`Profile` waits for `props.id` and exposes just the user’s name. When you create a query or mutation, it remembers the HTTP client and the closest `QUERY_CLIENT`. A later refresh uses those same clients. Outside an injector, supply `client` or `queryClient` and optionally `httpClient`. Call `destroy()` on each standalone query or mutation when you finish.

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

**What gets cached.** `transform` takes the full response and can return a promise. Its result becomes `data`. The `response` field holds the last raw response this particular query fetched. A cache hit can give you `data` before you have a `response`.

**Sharing a cache entry.** Each `transform` function normally has its own cache entry. To share an entry across equivalent transforms, give them the same `uniqKey`, such as `'name'`. That also makes the key predictable for SSR.

For account-specific data, include the account ID. A function can build the key from observable fields. Use JSON-compatible values. Keep credentials in transport settings. Of the `requestParams` options, only the effective base URL affects the key.

**After a save.** A successful mutation runs `invalidateEndpoints`. Here it marks queries tagged `Users` stale. You can filter by `endpoint`, `operationId`, `namespace`, `group`, `tag` or `predicate`. Match names with a string, array or regular expression. `'by-tag'` and `'by-group'` select related operations in the same namespace. `true` tries the group first, then tags.

**Cancellation.** The client cancels reads when no one needs them. Destroying a mutation aborts its active requests. You can also supply `requestParams.signal`.

For SSR, give each request its own injector. To supply a complete user record, call `client.setQueryData(getUser.toQueryKey({ id: 1 }), user)` inside it. The component reads that entry during rendering and subscribes once it mounts. Use the same base URL and key in the browser. A transformed result like the name above needs its own matching key.

## Add a “Load more” button {#load-more-pages}

`toInfiniteQuery` builds on [`infiniteQuery`](queries.md#load-pages). All pages with the same filters share a cache entry. In this directory, `offset` tells the server where the next page starts.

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

## Generator options

`generateApi` accepts the same options as `defineConfig` and returns the path to the generated file. Pass a base directory as the second argument to resolve relative paths. It defaults to the current directory.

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

If you enable contracts, install Zod with `pnpm add zod@^4.6.7`. The generated client only imports Zod in this mode. To try it without a backend, run `pnpm example:api` in the xmob repository. It generates the client, checks types and runs the [offline example](../examples/queries-api/main.ts).

Migrating from `mobx-tanstack-query-api`? Import the config from `@xmob/queries-api/cli`, keep the supported options above and regenerate the client. Register xmob’s `QUERY_CLIENT` and `HTTP_CLIENT` providers. Fill the cache with keys from the newly generated code.

## Test a request without a server {#test-endpoints}

Install `vitest` and `msw` as development dependencies. The following test uses `@xmob/queries-api/testing` to return Ada for a single request.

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

For retries, set up a sequence with `mockEndpointRequestSequence`. Inspect sent data with `captureEndpointRequestParams` and cache changes with `captureInvalidations`.

To exercise `fetch` itself, give your MSW server `mswEndpointHandler(getUser, ({ params }) => ({ id: Number(params.id), name: 'Ada' }))`. Use `mswEndpointErrorResponse` to simulate an HTTP error.
