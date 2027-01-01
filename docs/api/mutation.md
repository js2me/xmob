# mutation

`mutation(fn, options?)` from `@xmob/queries` returns a `Mutation<TData, TVariables, TError>`. Each call to `mutate(variables)` starts a write and returns its own promise.

If the server returns the saved record, write it to the cache in `onSuccess`. If the server only confirms the save, [mark the cached data as stale](create-query-client.md).

```ts
import { createQueryClient, mutation } from '@xmob/queries';

const client = createQueryClient();
const save = mutation(async (title: string) => ({ id: 1, title }), {
  client,
  onSuccess(item) {
    client.setQueryData(['item', item.id], item);
  },
});

try {
  const saved = await save.mutate('Docs');
  console.log(saved.title, save.status); // Docs success
} finally {
  save.destroy();
  client.destroy();
}
```

After `save.mutate('Docs')`, the callback stores the updated title under `['item', 1]`.

## Run a write and handle its result {#parameters}

Return data or a promise from `fn(variables, context)`. The `MutationContext` gives you a [query client](create-query-client.md) and an abort `signal`. Outside DI, supply `options.client` yourself.

The callbacks run for each call to `mutate`. If a callback returns a promise, `mutate` waits for it.

| Option                                       | When it runs                                                                                  |
| -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `onSuccess(data, variables, context)`        | After a successful write. Update or invalidate cached queries here.                           |
| `onError(error, variables, context)`         | When `fn` or `onSuccess` fails. The caller still needs to handle the rejection from `mutate`. |
| `onSettled(data, error, variables, context)` | After success or failure, provided the mutation hasn’t been destroyed.                        |

## When writes overlap {#result}

`status` starts at `idle` and moves to `pending`, then `success` or `error`. The most recent call controls `status`, `variables`, `data` and `error`. If it finishes before an earlier call, `isPending` stays `true` until the earlier call finishes too.

- `reset()` clears the visible state. Writes already in progress and their callbacks can still finish.
- `destroy()` aborts the shared signal, resets the state and blocks new calls. The owning injector does this automatically. The server may already have saved the change.
