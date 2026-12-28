# createQueryClient

`createQueryClient(options?)` из `@xmob/queries` возвращает `QueryClient`. Передайте один клиент [запросам](query.md), [постраничным спискам](infinite-query.md) и [мутациям](mutation.md), чтобы все они работали с одним кешем.

В примере клиент сохраняет заголовок проекта `42`. Вызов `invalidateQueries(['project'])` пометит запись этого проекта и все остальные записи с таким префиксом как устаревшие.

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

## Сколько хранить данные в кеше {#options-and-lifetime}

В `defaultOptions.queries` параметр `staleTime` задаёт, сколько времени данные считаются свежими (по умолчанию `0` мс). Параметр `gcTime` задаёт, сколько хранить запись без подписчиков (по умолчанию `300000` мс). Оба значения можно изменить для отдельного запроса.

В DI при первом обращении к `QUERY_CLIENT` каждый корневой инжектор создаёт свой клиент. Переопределите токен, если нужны [отдельные кеши](/ru/queries.md#choose-the-cache-lifetime). Если вы создали клиент сами, вызовите `destroy()`, когда он больше никому не нужен. Для собственной реализации можно унаследовать `BaseQueryClient`.

## Как читать и обновлять кеш {#cache-methods}

- `getQueryData(key)` возвращает данные, а `getQueryState(key)` — полное состояние запроса. Если ключ неизвестен, обе функции вернут `undefined`.
- `setQueryData(key, valueOrUpdater)` записывает значение или применяет функцию обновления и возвращает результат.
- `fetchQuery(options)` возвращает промис. Если в кеше есть свежие данные, клиент возьмёт их оттуда. Иначе дождётся результата запроса.
- `prefetchQuery(options)` заранее загружает данные в кеш. Возвращает `Promise<void>` и игнорирует ошибки запроса.
- `subscribe(options, listener)` синхронно передаёт состояние обработчику. Для отписки вызовите функцию, которую вернул `subscribe`.
- `clear()` очищает кеш. Когда сам клиент больше не нужен, вызовите `destroy()`.

[`invalidateQueries`, `refetchQueries`, `cancelQueries` и `removeQueries`](/ru/queries.md#work-with-cached-entries) принимают префикс ключа или функцию проверки. Для точного совпадения передайте `{ exact: true }`. При вызове `invalidateQueries` подходящие записи станут устаревшими. Для активных запросов с включённой загрузкой клиент заново получит данные.

## hashQueryKey

`hashQueryKey(key): string` превращает ключ в строку JSON, по которой клиент ищет запись в кеше. Передайте массив значений JSON. Порядок свойств в объекте не влияет на результат, а порядок элементов массива важен. Не включайте в ключи пароли и токены доступа.
