# infiniteQuery

Функція `infiniteQuery(source)` з `@xmob/queries` повертає `InfiniteQuery<TPage, TPageParam, TError>`. Усі сторінки та їхні курсори мають один спільний ключ кешу.

Список завантажує по два імені. На першій сторінці є Ada й Lin. Наступна починається зі зміщення `2` і містить лише Sam, тож на цьому завантаження завершується.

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

## Параметри {#options}

Передайте `InfiniteQueryOptions` або функцію, яка читає спостережувані вхідні дані й повертає параметри чи `null`. Візьміть за основу [параметри `query`](query.md#source-and-options) і задайте окремий ключ для даних, розбитих на сторінки. Додайте фільтри до ключа, а курсор передайте окремо як `pageParam`.

- `initialPageParam` — початковий курсор. Тут він дорівнює `0`.
- `fn({ key, signal, pageParam, direction })` завантажує одну сторінку. `direction` вказує напрямок запиту — уперед (`'forward'`) чи назад (`'backward'`).
- Повертайте наступний курсор із `getNextPageParam(last, pages, lastParam, pageParams)`. Для руху назад `getPreviousPageParam` отримує першу сторінку та її курсор замість останньої сторінки й відповідного курсора. Якщо в цьому напрямку сторінок більше немає, поверніть `null` або `undefined`.
- `maxPages` приймає невід’ємне ціле число. Після досягнення ліміту додавання сторінки видаляє одну сторінку з протилежного краю. Щоб зберігати всі сторінки, пропустіть ліміт або встановіть нуль.

## Як завантажити ще одну сторінку чи оновити список {#result}

В об’єкті `data` типу `InfiniteData<TPage, TPageParam>` значення `pageParams[i]` є курсором для `pages[i]`. Якщо `hasNextPage` істинне, викличте `fetchNextPage()`. Для руху в іншому напрямку перевірте `hasPreviousPage` і викличте `fetchPreviousPage()`. Обидва методи повертають проміс з оновленими даними.

Щоб перевірити, чи триває завантаження, читайте `isFetchingNextPage` і `isFetchingPreviousPage`. Для перевірки помилок є `isFetchNextPageError` і `isFetchPreviousPageError`.

`refetch()` починає з першого курсора, що залишився в кеші. Під час завантаження метод заново обчислює решту курсорів і замінює список лише після успішного отримання всіх запитаних сторінок.
