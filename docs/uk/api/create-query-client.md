# createQueryClient

Функція `createQueryClient(options?)` з `@xmob/queries` повертає `QueryClient`. Щоб запис в одному місці оновлював кешовані дані в іншому, передайте той самий клієнт [запитам](query.md), [спискам із розбиттям на сторінки](infinite-query.md) й [мутаціям](mutation.md).

Тут клієнт кешує назву проєкту `42`. Виклик `invalidateQueries` із префіксом `['project']` позначає як застарілі дані цього й усіх інших проєктів із таким префіксом ключа.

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

## Як довго дані зберігаються в кеші {#options-and-lifetime}

У `defaultOptions.queries` параметр `staleTime` визначає, як довго дані вважаються актуальними (за замовчуванням `0` мс). Параметр `gcTime` задає, як довго зберігати в пам’яті запис, яким уже не користуються (за замовчуванням `300000` мс). Обидва параметри можна змінити для окремого запиту.

Якщо ви використовуєте DI, перше звернення до `QUERY_CLIENT` створює один клієнт на кореневий інжектор. Перевизначте цей токен, щоб [розділити кеші](/uk/queries.md#choose-the-cache-lifetime). Якщо ви створюєте клієнт самостійно, викличте `destroy()`, коли ним уже ніхто не користується. Щоб змінити поведінку клієнта, можна розширити `BaseQueryClient`.

## Як читати й змінювати дані в кеші {#cache-methods}

- Прочитайте дані через `getQueryData(key)` або весь стан через `getQueryState(key)`. Для невідомого ключа обидва методи повертають `undefined`.
- `setQueryData(key, valueOrUpdater)` зберігає значення або застосовує функцію оновлення й повертає отримані дані.
- `fetchQuery(options)` повертає проміс. Якщо є актуальні дані, метод використовує їх, інакше чекає на відповідь.
- `prefetchQuery(options)` завантажує дані заздалегідь. Метод повертає `Promise<void>` та ігнорує помилки запиту.
- `subscribe(options, listener)` синхронно передає стан обробнику. Щоб відписатися, викличте повернену функцію.
- `clear()` очищає кеш. Коли сам клієнт уже не потрібен, викличте `destroy()`.

[`invalidateQueries`, `refetchQueries`, `cancelQueries` й `removeQueries`](/uk/queries.md#work-with-cached-entries) приймають префікс ключа або предикат. Для точного збігу одного ключа передайте `{ exact: true }`. Після інвалідації відповідні записи позначаються як застарілі. Клієнт повторно завантажує активні записи, для яких дозволено завантаження.

## hashQueryKey

`hashQueryKey(key): string` перетворює ключ на стабільний рядок JSON для пошуку в кеші. Передайте масив значень JSON. Перестановка властивостей об’єкта не змінює ключ, а перестановка елементів масиву змінює. Не додавайте до ключів паролі й токени доступу.
