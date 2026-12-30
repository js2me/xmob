# @xmob/queries-api

Generate typed HTTP endpoints from OpenAPI or Swagger and use them with [xmob queries](https://github.com/js2me/xmob/blob/main/docs/queries.md).

```sh
pnpm add @xmob/core @xmob/queries @xmob/queries-api
pnpm add -D swagger-typescript-api
```

Create `api-codegen.config.ts` next to your specification.

```ts
import { defineConfig } from '@xmob/queries-api/cli';

export default defineConfig({
  input: './openapi.yaml',
  output: './src/api',
  groupBy: 'tag',
  namespace: 'api',
});
```

Run `pnpm exec xmob generate api` with Node.js 24. The command comes with `@xmob/core`. It writes `src/api/index.ts` and preserves other files in the directory. For scripts, import `defineConfig` and `generateApi` from `@xmob/queries-api/cli`. This entry loads the Swagger generator on demand and loads Zod only when generating contracts.

For the [example schema](https://github.com/js2me/xmob/blob/main/examples/queries-api/openapi.yaml), a model can use these endpoints.

```ts
import { api } from './api';

const { getUser, updateUser } = api.users;

export class Profile {
  constructor(readonly props: { id: number }) {}

  user = getUser.toQuery({ params: () => ({ id: this.props.id }) });
  save = updateUser.toMutation({ invalidateEndpoints: { tag: 'Users' } });
}
```

Call `await getUser({ id: 1 })` directly for a single HTTP response. Use `HTTP_CLIENT` to provide a base URL and request settings. Queries and mutations share the scoped `QUERY_CLIENT`.

See the [guide](https://github.com/js2me/xmob/blob/main/docs/queries-api.md) for pagination, filtering, optional Zod validation and Vitest and MSW helpers. The main entry has no runtime dependencies beyond the two xmob peers.
