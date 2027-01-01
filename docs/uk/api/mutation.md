# mutation

Функція `mutation(fn, options?)` з `@xmob/queries` повертає `Mutation<TData, TVariables, TError>`. Кожен виклик `mutate(variables)` запускає запис і повертає власний проміс.

Якщо сервер повертає збережений запис, оновіть кеш без повторного запиту. Якщо у відповіді лише підтвердження, [позначте відповідні дані як застарілі](create-query-client.md).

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

Після `save.mutate('Docs')` обробник `onSuccess` зберігає дані з новим заголовком у кеші за ключем `['item', 1]`.

## Як виконати запис та обробити результат {#parameters}

Поверніть із `fn(variables, context)` дані або проміс. З `MutationContext` можна отримати [клієнт запитів](create-query-client.md) і сигнал скасування `signal`. Поза DI задайте `options.client` самостійно.

Обробники спрацьовують для кожного виклику `mutate`. Якщо обробник повертає проміс, `mutate` чекає на його завершення.

| Параметр                                     | Коли виконується                                                                              |
| -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `onSuccess(data, variables, context)`        | Коли `fn` повернула результат. Тут можна оновити кеш або позначити дані як застарілі.         |
| `onError(error, variables, context)`         | Якщо `fn` або `onSuccess` завершилися з помилкою. Обробіть її також у місці виклику `mutate`. |
| `onSettled(data, error, variables, context)` | Після успіху чи помилки, якщо мутацію ще не знищено.                                          |

## Коли кілька записів виконуються одночасно {#result}

Спершу `status` має значення `idle`, далі переходить у `pending`, а потім у `success` або `error`. Останній розпочатий виклик визначає `status`, `variables`, `data` і `error`. Навіть якщо цей виклик завершиться першим, `isPending` залишиться `true`, доки не завершаться решта записів.

- `reset()` скидає видимий стан. Уже розпочаті записи та їхні обробники можуть завершитися.
- `destroy()` надсилає спільний сигнал скасування, скидає стан і блокує нові виклики. Інжектор, якому належить мутація, робить це автоматично. Сервер на той час уже міг зберегти зміну.
