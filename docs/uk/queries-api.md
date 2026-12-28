# Генерація клієнта API {#generating-an-api-client}

За файлом OpenAPI або Swagger `@xmob/queries-api` генерує функцію TypeScript для кожної операції. Згенеруємо `getUser`, викличемо її один раз, щоб прочитати HTTP-відповідь, а потім використаємо в моделі, яка [кешує та оновлює результат](queries.md).

## Як згенерувати клієнт із файлу {#install-and-generate}

Команда `xmob` постачається з `@xmob/core` і працює в Node.js 24. Установіть генератор у проєкті, де виконуватимете команду.

```sh
pnpm add @xmob/core @xmob/queries @xmob/queries-api
pnpm add -D swagger-typescript-api
```

Збережіть [приклад схеми](../examples/queries-api/openapi.yaml) у файлі `openapi.yaml`. Поруч створіть `api-codegen.config.ts` із такими налаштуваннями й запустіть генератор.

```ts
import { defineConfig } from '@xmob/queries-api/cli';

export default defineConfig({
  input: './openapi.yaml',
  output: './src/api',
  groupBy: 'tag',
  namespace: 'api',
});
```

```sh
pnpm exec xmob generate api
```

Перевірте, чи з’явився `src/api/index.ts`. Якщо генерація не вдасться, остання успішно згенерована версія збережеться. Решта файлів у каталозі залишаться без змін.

CLI шукає файл `api-codegen.config` з розширенням `.ts`, `.js`, `.mjs` або `.json`. Шляхи визначаються відносно цього файлу. Щоб вибрати іншу конфігурацію, передайте `--config` або `-c`.

```sh
pnpm exec xmob generate api --config services/users/api.config.ts
pnpm exec xmob generate --help
```

## Як завантажити користувача й змінити його ім’я {#use-the-generated-endpoints}

У прикладі схеми ідентифікатор користувача входить до шляху, тому викликайте `getUser({ id: 1 })`. Нове ім’я передайте в `body`, параметри URL — у `query`, заголовки — у `headers`, а параметри Fetch на кшталт `signal` — у `requestParams`. Замініть `https://api.example.com` на URL свого сервера.

```ts
import { createInjector } from '@xmob/core';
import { HTTP_CLIENT, HttpClient } from '@xmob/queries-api';
import { api, type User } from './api';

const app = createInjector([
  { provide: HTTP_CLIENT, useValue: new HttpClient({ baseUrl: 'https://api.example.com' }) },
]);
const { getUser, updateUser } = api.users;

try {
  const response = await app.run(() => getUser({ id: 1 }));
  const user: User = response.data;
  console.log(response.status, user.name);

  const detail = app.run(() => getUser.toQuery({ params: { id: 1 } }));
  const save = app.run(() => updateUser.toMutation({ invalidateEndpoints: { tag: 'Users' } }));
  await detail.refetch();
  await save.mutate({ id: 1, body: { name: 'Lin' } });
  console.log(detail.data?.name);
} finally {
  app.destroy();
}
```

І `getUser(params)`, і `getUser.request(params)` повертають проміс із `HttpResponse`. Дані користувача містяться в `data`, відомості про HTTP — в `status` та `headers`, а початкова відповідь Fetch — в `originalResponse`. За неуспішного статусу проміс відхиляється з `HttpResponse`, що містить `error`. У блоці catch перевірка `isHttpBadResponse(error, 404)` відрізняє відсутнього користувача від помилок мережі чи валідації.

Без провайдера `HTTP_CLIENT` прямий виклик використовує `fetch` платформи. Налаштуйте `HttpClient`, щоб мати спільні `baseUrl`, `baseApiParams` або власний `fetch`. Асинхронний `interceptor(params)` може повернути змінені параметри запиту. Вказаний у запиті `baseUrl` має пріоритет над URL клієнта та URL сервера зі схеми.

## Як відстежувати ідентифікатор користувача в моделі {#reactive-reads-and-writes}

`Profile` чекає на `props.id` і надає лише ім’я користувача. Під час створення запит або мутація запам’ятовує HTTP-клієнт і найближчий `QUERY_CLIENT`. Оновлення використовує ті самі клієнти. Поза інжектором передайте `client` або `queryClient` й за потреби `httpClient`. Після роботи викличте `destroy()` для кожного окремо створеного запиту чи мутації.

```ts
import { getUser, updateUser } from './api';

export class Profile {
  constructor(readonly props: { id?: number }) {}

  name = getUser.toQuery({
    params: () => (this.props.id == null ? null : { id: this.props.id }),
    transform: ({ data }) => data.name,
    uniqKey: 'name',
  });

  save = updateUser.toMutation({ invalidateEndpoints: { tag: 'Users' } });
}
```

**Коли завантажувати дані?** Якщо `params` поверне `null`, `undefined` або `false`, запит від’єднається від запису кешу. З `enabled: false` він далі відстежує запис без автоматичного завантаження. Метод `update(options)` змінює лише передані параметри. Метод `start(params)` задає параметри й повторює запит.

**Що потрапляє до кешу?** `transform` отримує повну відповідь і може повернути проміс. Результат стає `data`. Поле `response` містить останню необроблену відповідь, яку отримав саме цей запит. Якщо дані є в кеші, `data` може з’явитися раніше за `response`.

**Спільний запис кешу.** Зазвичай кожна функція `transform` має власний запис. Щоб рівнозначні перетворення використовували один запис, дайте їм однаковий `uniqKey`, наприклад `'name'`. Так ключ буде передбачуваним і для SSR.

Для даних облікового запису додайте в ключ його ідентифікатор. Функція може скласти ключ зі спостережуваних полів. Використовуйте сумісні з JSON значення, а дані для автентифікації залиште в налаштуваннях транспорту. З параметрів `requestParams` на ключ впливає лише фактичний базовий URL.

**Після збереження.** Успішна мутація викликає `invalidateEndpoints`. Тут він позначає запити з тегом `Users` як застарілі. Фільтрувати можна за `endpoint`, `operationId`, `namespace`, `group`, `tag` або `predicate`. Для назв підходять рядки, масиви й регулярні вирази. `'by-tag'` та `'by-group'` вибирають пов’язані операції в тому самому просторі імен. З `true` спочатку перевіряється група, потім теги.

**Скасування.** Клієнт скасовує читання, коли вони вже нікому не потрібні. Знищення мутації перериває її активні запити. Також можна передати `requestParams.signal`.

Для SSR виділіть кожному запиту свій інжектор. Щоб передати повний запис користувача, усередині інжектора викличте `client.setQueryData(getUser.toQueryKey({ id: 1 }), user)`. Компонент читає запис під час рендерингу й підписується після монтування. У браузері використайте той самий базовий URL і ключ. Перетвореному результату, наприклад імені вище, потрібен власний відповідний ключ.

## Як додати кнопку «Завантажити ще» {#load-more-pages}

`toInfiniteQuery` працює на основі [`infiniteQuery`](queries.md#load-pages). Сторінки з однаковими фільтрами мають спільний запис у кеші. У цьому довіднику `offset` повідомляє серверу, де починається наступна сторінка.

```ts
import { getUsers } from './api';

export class Directory {
  users = getUsers.toInfiniteQuery({
    initialPageParam: { offset: 0 },
    mergePageParam: 'query',
    getNextPageParam: (last, _, cursor) =>
      last.length ? { offset: cursor.offset + last.length } : null,
    maxPages: 5,
  });

  async loadMore() {
    if (this.users.hasNextPage) await this.users.fetchNextPage();
    return this.users.data?.pages.flat();
  }
}
```

`mergePageParam: 'query'` об’єднує об’єкт курсора з параметрами URL. Інші варіанти — `'body'`, `'headers'` та `'params'` верхнього рівня. Для числового курсора передайте функцію на зразок `(params, offset) => ({ ...params, query: { offset } })`. Щоб завчасно покласти сторінки в кеш, використовуйте `toInfiniteQueryKey`.

## Параметри генератора {#generator-options}

`generateApi` приймає ті самі параметри, що й `defineConfig`, і повертає шлях до згенерованого файлу. Другим аргументом можна передати базовий каталог для відносних шляхів. Типово це поточний каталог.

```ts
import { generateApi } from '@xmob/queries-api/cli';

await generateApi({
  input: 'https://api.example.com/openapi.json',
  output: './src/api',
  filterEndpoints: ({ raw }) => raw.tags?.includes('Users') ?? false,
  formatEndpointName: (name) => (name === 'patchUser' ? 'updateUser' : name),
});
```

| Параметр             | Поведінка                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `input`              | Локальний файл JSON чи YAML, URL HTTP(S) або об’єкт специфікації                                                          |
| `output`             | Каталог для згенерованого `index.ts`                                                                                      |
| `groupBy: 'tag'`     | Використовує перший тег як назву групи. Операції без тегів потрапляють у `other`.                                         |
| `namespace`          | Надає доступ до груп чи операцій через об’єкт, наприклад `api.users.getUser`. Іменовані імпорти теж працюють.             |
| `filterEndpoints`    | Вибирає ідентифікатори операцій за рядком, списком чи регулярним виразом або застосовує предикат до розібраного маршруту. |
| `formatEndpointName` | Формує унікальний ідентифікатор TypeScript із запропонованого імені й розібраного маршруту.                               |
| `zodContracts: true` | Генерує схеми Zod для перевірки параметрів до надсилання й валідації успішних відповідей.                                 |

Якщо ввімкнете контракти, установіть Zod командою `pnpm add zod@^4.6.7`. Згенерований клієнт імпортує Zod лише в цьому режимі. Щоб спробувати його без сервера, виконайте `pnpm example:api` у репозиторії xmob. Команда згенерує клієнт, перевірить типи й запустить [автономний приклад](../examples/queries-api/main.ts).

Якщо переходите з `mobx-tanstack-query-api`, імпортуйте конфігурацію з `@xmob/queries-api/cli`, залиште підтримувані параметри з таблиці й повторно згенеруйте клієнт. Зареєструйте провайдери xmob для `QUERY_CLIENT` та `HTTP_CLIENT`. Заповніть кеш за ключами з нового коду.

## Як перевірити запит без сервера {#test-endpoints}

Установіть `vitest` та `msw` як залежності для розробки. У тесті нижче `@xmob/queries-api/testing` повертає Ada для одного запиту.

```ts
import { mockEndpointRequestOnce } from '@xmob/queries-api/testing';
import { expect, test } from 'vitest';
import { getUser } from './api';

test('loads a user', async () => {
  const spy = mockEndpointRequestOnce(getUser, { success: { id: 1, name: 'Ada' } });
  try {
    expect((await getUser({ id: 1 })).data.name).toBe('Ada');
  } finally {
    spy.mockRestore();
  }
});
```

Для повторних спроб задайте послідовність через `mockEndpointRequestSequence`. Перевіряйте надіслані дані за допомогою `captureEndpointRequestParams`, а зміни в кеші — через `captureInvalidations`.

Щоб перевірити сам `fetch`, передайте серверу MSW `mswEndpointHandler(getUser, ({ params }) => ({ id: Number(params.id), name: 'Ada' }))`. Для імітації помилки HTTP використайте `mswEndpointErrorResponse`.
