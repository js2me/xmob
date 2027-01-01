# mutation

`mutation(fn, options?)` из `@xmob/queries` создаёт объект `Mutation<TData, TVariables, TError>` для отправки изменений на сервер. Каждый вызов `mutate(variables)` запускает `fn` и возвращает отдельный промис с результатом.

Если сервер возвращает сохранённые данные, обновите кеш без повторного запроса. Если в ответе только подтверждение, [пометьте данные в кеше как устаревшие](create-query-client.md).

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

После `save.mutate('Docs')` обработчик `onSuccess` сохраняет данные с новым заголовком в кеше по ключу `['item', 1]`.

## Как отправить изменения и обработать результат {#parameters}

Верните из `fn(variables, context)` данные или промис. В `MutationContext` доступны [клиент запросов](create-query-client.md) и сигнал отмены `signal`. Без инжектора укажите `options.client` явно.

Каждый вызов `mutate` запускает свои обработчики и дожидается промисов, которые они возвращают. После `destroy()` xmob не запускает новые обработчики.

| Параметр                                     | Когда вызывается                                                                               |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `onSuccess(data, variables, context)`        | Когда `fn` вернула результат. Здесь можно обновить кеш или пометить данные как устаревшие.     |
| `onError(error, variables, context)`         | Если `fn` или `onSuccess` завершились с ошибкой. Обработайте её также в месте вызова `mutate`. |
| `onSettled(data, error, variables, context)` | После завершения операции, независимо от результата.                                           |

## Если запустить несколько мутаций одновременно {#result}

Начальный `status` равен `idle`. При вызове `mutate` он меняется на `pending`, затем на `success` или `error`.

Поля `status`, `variables`, `data` и `error` относятся к последнему вызову `mutate`. Если второе сохранение завершится раньше первого, вы увидите результат второго. Флаг `isPending` останется равным `true`, пока не завершатся оба.

- `reset()` возвращает мутацию в начальное состояние. Предыдущие операции и их обработчики продолжат работу, но их результаты не появятся в полях мутации.
- `destroy()` отправляет сигнал отмены всем текущим операциям, сбрасывает состояние и запрещает новые вызовы. При закрытии инжектор вызывает `destroy()` автоматически. К этому времени сервер уже мог сохранить изменения.
