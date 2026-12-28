# infiniteQuery

`infiniteQuery(source)` из `@xmob/queries` возвращает `InfiniteQuery<TPage, TPageParam, TError>`. Все страницы и их курсоры хранятся в кеше под одним ключом.

В примере список загружается по два имени. На первой странице будут Ada и Lin. Вторая страница начинается со смещения `2` и содержит только Sam. На этом загрузка заканчивается.

```ts
import { createQueryClient, infiniteQuery } from '@xmob/queries';

const client = createQueryClient();
const rows = ['Ada', 'Lin', 'Sam'];
const list = infiniteQuery({
  client,
  key: ['people', 'pages'],
  initialPageParam: 0,
  fn: ({ pageParam }) => rows.slice(pageParam, pageParam + 2),
  getNextPageParam: (last, pages, offset) => (last.length === 2 ? offset + 2 : null),
});

try {
  await list.refetch();
  if (list.hasNextPage) await list.fetchNextPage();
  console.log(list.data?.pages.flat()); // ['Ada', 'Lin', 'Sam']
} finally {
  list.destroy();
  client.destroy();
}
```

## Параметры {#options}

Передайте `InfiniteQueryOptions` или функцию, которая читает наблюдаемые значения и возвращает настройки либо `null`. Подходят [параметры `query`](query.md#source-and-options), но для постраничных данных нужен отдельный ключ. Включите в него фильтры. Курсор передавайте отдельно в `pageParam`.

- `initialPageParam` задаёт начальный курсор. В примере это `0`.
- `fn({ key, signal, pageParam, direction })` загружает одну страницу. Направление `direction` принимает значение `'forward'` или `'backward'`.
- Верните следующий курсор из `getNextPageParam(last, pages, lastParam, pageParams)`. Для движения назад можно задать `getPreviousPageParam`. Её первый и третий аргументы — первая страница и её курсор. Если дальше страниц нет, верните `null` или `undefined`.
- `maxPages` принимает целое неотрицательное число. Когда лимит исчерпан, добавление новой страницы удаляет одну с противоположного конца списка. Чтобы хранить все страницы, пропустите параметр или передайте ноль.

## Как загрузить ещё одну страницу или обновить список {#result}

В `data` типа `InfiniteData<TPage, TPageParam>` каждой странице `pages[i]` соответствует курсор `pageParams[i]`. Если `hasNextPage` равен `true`, вызовите `fetchNextPage()`. Для движения назад проверьте `hasPreviousPage` и вызовите `fetchPreviousPage()`. Оба метода возвращают промис с обновлёнными данными.

За ходом загрузки в каждом направлении можно следить по `isFetchingNextPage` и `isFetchingPreviousPage`. Об ошибках сообщают `isFetchNextPageError` и `isFetchPreviousPageError`.

`refetch()` начинает с первого курсора, оставшегося в кеше. Во время загрузки он заново вычисляет следующие курсоры и заменяет список, только когда получены все запрошенные страницы.
