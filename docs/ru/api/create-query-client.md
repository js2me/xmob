# createQueryClient

`createQueryClient(options?)` из `@xmob/queries` возвращает `QueryClient` с собственным кешем. Чтобы [запросы](query.md), [постраничные списки](infinite-query.md) и [мутации](mutation.md) работали с общими данными, передайте им один клиент.

```ts
import { createQueryClient } from '@xmob/queries';

const client = createQueryClient({
  defaultOptions: { queries: { staleTime: 30_000, gcTime: 300_000 } },
});

const key = ['project', 42];
client.setQueryData(key, 'Draft');
console.log(client.getQueryData<string>(key)); // Draft
await client.invalidateQueries(['project']);
console.log(client.getQueryState(key)?.isStale); // true
client.destroy();
```

В примере `invalidateQueries(['project'])` помечает данные проекта `42` как устаревшие. Активных подписчиков нет, поэтому `Draft` остаётся в кеше без повторной загрузки.

## Сколько хранить данные в кеше {#options-and-lifetime}

Оба интервала в `defaultOptions.queries` задают в миллисекундах. Их можно переопределить для отдельного запроса.

- `staleTime` определяет, как долго данные считаются актуальными. По умолчанию `0` — данные устаревают сразу.
- `gcTime` определяет, как долго клиент хранит запись без подписчиков. По умолчанию `300_000` (пять минут).

При первом обращении к `QUERY_CLIENT` корневой инжектор создаёт свой клиент. Для [отдельного кеша](/ru/queries.md#choose-the-cache-lifetime) переопределите провайдер этого токена. Для собственной реализации клиента создайте подкласс `BaseQueryClient`.

## Как читать и обновлять кеш {#cache-methods}

- `getQueryData(key)` возвращает данные, а `getQueryState(key)` — полное состояние запроса. Если ключ неизвестен, обе функции вернут `undefined`.
- `setQueryData(key, valueOrUpdater)` сохраняет и возвращает новое значение. Вместо значения можно передать функцию обновления. Если она вернёт `undefined`, кеш не изменится.
- `fetchQuery(options)` возвращает промис с данными. Если загрузка уже идёт, клиент ждёт результата. Иначе он берёт актуальные данные из кеша или отправляет запрос.
- `prefetchQuery(options)` заранее загружает данные в кеш. Возвращает `Promise<void>` и игнорирует ошибки запроса.
- `subscribe(options, listener)` сразу передаёт обработчику текущее состояние, затем сообщает об изменениях. Чтобы отписаться, вызовите функцию, которую вернул `subscribe`.
- `clear()` очищает кеш. Если вы создали клиент самостоятельно, в конце работы вызовите `destroy()`.

Методы [`invalidateQueries`, `refetchQueries`, `cancelQueries` и `removeQueries`](/ru/queries.md#work-with-cached-entries) принимают начало ключа или функцию отбора. Для точного совпадения передайте `{ exact: true }`. Вызов `invalidateQueries` помечает данные как устаревшие и обновляет их для подписчиков с включённой загрузкой.

## hashQueryKey

`hashQueryKey(key): string` преобразует массив значений в строку JSON, по которой клиент ищет запись в кеше. Порядок свойств объекта не влияет на результат. Порядок элементов массива важен. Не включайте в ключи пароли и токены доступа.
