# infiniteQuery

`infiniteQuery(source)` из `@xmob/queries` загружает список по страницам и возвращает `InfiniteQuery<TPage, TPageParam, TError>`. Клиент хранит все загруженные страницы и их курсоры в одной записи кеша.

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

Здесь курсор — индекс первого элемента страницы. При `pageParam: 0` запрос возвращает `Ada` и `Lin`, при `pageParam: 2` — `Sam`. На второй странице только один элемент, поэтому `getNextPageParam` возвращает `null`.

## Параметры {#options}

Передайте объект `InfiniteQueryOptions` или функцию, которая читает наблюдаемые значения и возвращает настройки либо `null`. Подходят [параметры обычного запроса](query.md#source-and-options), но для постраничных данных нужен отдельный ключ с фильтрами. Курсор xmob передаёт в `pageParam`.

- `initialPageParam` задаёт начальный курсор.
- `fn({ key, signal, pageParam, direction })` загружает одну страницу. Направление `direction` принимает значение `'forward'` или `'backward'`.
- `getNextPageParam(last, pages, lastParam, pageParams)` вычисляет курсор следующей страницы.
- Для загрузки предыдущей страницы задайте `getPreviousPageParam`. В первом и третьем аргументах она получает первую страницу и её курсор. Если дальше страниц нет, верните `null` или `undefined`.
- `maxPages` — целое неотрицательное число. При достижении лимита xmob удаляет страницу с противоположного конца списка. Чтобы хранить все страницы, пропустите параметр или передайте ноль.

## Как загрузить ещё одну страницу или обновить список {#result}

В объекте `data` типа `InfiniteData<TPage, TPageParam>` каждой странице `pages[i]` соответствует курсор `pageParams[i]`. Если `hasNextPage` равен `true`, вызовите `fetchNextPage()`. Для загрузки предыдущей страницы проверьте `hasPreviousPage` и вызовите `fetchPreviousPage()`. Оба метода возвращают промис с обновлёнными данными.

Флаги `isFetchingNextPage` и `isFetchingPreviousPage` показывают, загружается ли страница в выбранном направлении. Об ошибках сообщают `isFetchNextPageError` и `isFetchPreviousPageError`.

При обновлении списка `refetch()` начинает загрузку с первого курсора, который остался в кеше. Метод заново вычисляет каждый следующий курсор и заменяет список, когда получит все запрошенные страницы.
