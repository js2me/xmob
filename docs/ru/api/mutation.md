# mutation

`mutation(fn, options?)` из `@xmob/queries` возвращает `Mutation<TData, TVariables, TError>`. Каждый вызов `mutate(variables)` запускает запись и возвращает отдельный промис.

Если сервер возвращает сохранённую запись, обновите кеш без повторного запроса. Если в ответе только подтверждение, [пометьте нужные данные как устаревшие](create-query-client.md).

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

## Как выполнить запись и обработать результат {#parameters}

Верните из `fn(variables, context)` данные или промис. В `MutationContext` доступны [клиент запросов](create-query-client.md) и сигнал отмены `signal`. Вне DI задайте `options.client` явно.

Обработчики срабатывают для каждого вызова `mutate`. Если обработчик вернёт промис, `mutate` дождётся его завершения.

| Параметр                                     | Когда вызывается                                                                          |
| -------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `onSuccess(data, variables, context)`        | После успешной записи. Здесь можно обновить данные в кеше или пометить их как устаревшие. |
| `onError(error, variables, context)`         | При ошибке записи. В месте вызова `mutate` всё равно нужно обработать ошибку промиса.     |
| `onSettled(data, error, variables, context)` | После успеха или ошибки, если к этому моменту вы ещё не вызвали `destroy()`.              |

## Если несколько записей идут одновременно {#result}

Начальный `status` равен `idle`. При записи он меняется на `pending`, а затем на `success` или `error`. Значения `status`, `variables`, `data` и `error` относятся к последнему вызову. Даже если он завершился первым, `isPending` останется `true` до завершения остальных вызовов.

- `reset()` сбрасывает состояние, которое видит интерфейс. Уже запущенные запросы и их обработчики могут завершиться позже.
- `destroy()` отправляет общий сигнал отмены, сбрасывает состояние и запрещает новые вызовы. При закрытии инжектора это происходит автоматически. Сервер к этому моменту уже мог сохранить изменения.
