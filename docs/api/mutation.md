# mutation

`mutation(fn, options?)` from `@xmob/queries` returns a `Mutation<TData, TVariables, TError>`. Calling `mutate(variables)` starts a write and returns a promise for that call.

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

## Parameters

`fn(variables, context)` returns data or a promise. The `MutationContext` provides the [query client](create-query-client.md) and an abort `signal`. Set `options.client` explicitly outside an injection scope.

Each call has its own callbacks. You can return promises from these callbacks to include the work in the mutation's lifetime.

| Option                                       | When it runs                                                   |
| -------------------------------------------- | -------------------------------------------------------------- |
| `onSuccess(data, variables, context)`        | The write succeeds. Update or invalidate related queries here. |
| `onError(error, variables, context)`         | The write fails. Handle the rejection of `mutate` too.         |
| `onSettled(data, error, variables, context)` | After success or failure, while the mutation is alive.         |

## Result

`status` is `idle`, `pending`, `success` or `error`. The latest call determines `variables`, `data` and `error`. When calls overlap, `isPending` stays true until all outstanding writes finish.

- `reset()` clears the displayed state. Earlier requests and their callbacks can still finish.
- `destroy()` aborts the shared signal, resets state and prevents further calls. An owning injector does this automatically. A server may already have applied the write.
