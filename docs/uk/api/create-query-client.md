# createQueryClient

Функція `createQueryClient(options?)` з `@xmob/queries` повертає `QueryClient`. Щоб запис в одному місці оновлював кешовані дані в іншому, передайте той самий клієнт [запитам](query.md), [спискам із розбиттям на сторінки](infinite-query.md) й [мутаціям](mutation.md).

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

У прикладі `invalidateQueries(['project'])` позначає дані проєкту `42` як застарілі. Активних підписників немає, тому `Draft` залишається в кеші без повторного завантаження.

## Як довго дані зберігаються в кеші {#options-and-lifetime}

У `defaultOptions.queries` параметр `staleTime` визначає, як довго дані залишаються актуальними (за замовчуванням `0` мс). Параметр `gcTime` задає час зберігання запису без підписників (за замовчуванням `300_000` мс, або п’ять хвилин). Обидва параметри можна змінити для окремого запиту.

Якщо ви використовуєте DI, перше звернення до `QUERY_CLIENT` створює один клієнт на кореневий інжектор. Перевизначте цей токен, щоб [розділити кеші](/uk/queries.md#choose-the-cache-lifetime). Якщо ви створюєте клієнт самостійно, викличте `destroy()`, коли ним уже ніхто не користується. Щоб змінити поведінку клієнта, можна розширити `BaseQueryClient`.

## Як читати й змінювати дані в кеші {#cache-methods}

- Прочитайте дані через `getQueryData(key)` або весь стан через `getQueryState(key)`. Для невідомого ключа обидва методи повертають `undefined`.
- `setQueryData(key, valueOrUpdater)` зберігає значення або застосовує функцію оновлення й повертає отримані дані.
- `fetchQuery(options)` повертає проміс. Якщо є актуальні дані, метод використовує їх, інакше чекає на відповідь.
- `prefetchQuery(options)` завантажує дані заздалегідь. Метод повертає `Promise<void>` та ігнорує помилки запиту.
- `subscribe(options, listener)` одразу передає обробнику поточний стан, а потім повідомляє про зміни. Щоб відписатися, викличте функцію, яку повернув `subscribe`.
- `clear()` очищає кеш. Коли сам клієнт уже не потрібен, викличте `destroy()`.

[`invalidateQueries`, `refetchQueries`, `cancelQueries` й `removeQueries`](/uk/queries.md#work-with-cached-entries) приймають префікс ключа або предикат. Для точного збігу одного ключа передайте `{ exact: true }`. Після інвалідації відповідні записи позначаються як застарілі. Клієнт повторно завантажує активні записи, для яких дозволено завантаження.

## hashQueryKey

`hashQueryKey(key): string` перетворює ключ на стабільний рядок JSON для пошуку в кеші. Передайте масив значень JSON. Перестановка властивостей об’єкта не змінює ключ, а перестановка елементів масиву змінює. Не додавайте до ключів паролі й токени доступу.
