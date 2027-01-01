# Генерація клієнта API {#generating-an-api-client}

Пакет `@xmob/queries-api` створює функцію TypeScript для кожної операції з OpenAPI або Swagger. Для разового запиту викличте функцію напряму. Щоб використовувати відповідь у кількох компонентах, [збережіть дані в кеші](queries.md) через `toQuery`.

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

Команда створить `src/api/index.ts` із функціями `getUsers`, `getUser` й `updateUser`. Якщо генерація завершиться з помилкою, попередня версія файлу збережеться. Решту файлів у каталозі генератор не змінює.

CLI шукає файл `api-codegen.config` з розширенням `.ts`, `.js`, `.mjs` або `.json`. Шляхи визначаються відносно цього файлу. Щоб вибрати іншу конфігурацію, передайте `--config` або `-c`.

```sh
pnpm exec xmob generate api --config services/users/api.config.ts
pnpm exec xmob generate --help
```

## Виклик згенерованих функцій {#use-the-generated-endpoints}

У прикладі `getUser({ id: 1 })` надсилає `GET /users/1`. Виклик `save.mutate` змінює ім’я користувача на `Lin`, після чого клієнт заново завантажує профіль. Замініть `https://api.example.com` адресою свого сервера.

Параметри шляху, наприклад `id`, передавайте на верхньому рівні об’єкта. Тіло запиту вкажіть у `body`, рядок запиту — у `query`, заголовки — у `headers`. Налаштування `fetch`, наприклад `signal`, передайте в `requestParams`.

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

Виклики `getUser(params)` і `getUser.request(params)` повертають проміс з об’єктом `HttpResponse`. Поле `data` містить тіло відповіді, `status` — HTTP-статус, `headers` — заголовки, а `originalResponse` — початковий об’єкт `Response`.

Якщо сервер повернув помилку, `await getUser(params)` викине `HttpResponse` з тілом помилки в полі `error`. У блоці `catch` викличте `isHttpBadResponse(error, 404)`, щоб відрізнити HTTP 404 від мережевих помилок і помилок перевірки даних.

Без провайдера `HTTP_CLIENT` прямий виклик використовує `fetch` платформи. Налаштуйте `HttpClient`, щоб мати спільні `baseUrl`, `baseApiParams` або власний `fetch`. Асинхронний `interceptor(params)` може повернути змінені параметри запиту.

Клієнт спочатку перевіряє `requestParams.baseUrl`, потім свій `baseUrl`. Якщо жодну адресу не задано, він використовує адресу сервера зі специфікації.

## Реактивні параметри запиту та мутації {#reactive-reads-and-writes}

Запит `name` у моделі `Profile` завантажує ім’я користувача, коли з’являється або змінюється `props.id`. Для повторного завантаження xmob використовує ті самі клієнти, які отримав за токенами `HTTP_CLIENT` і `QUERY_CLIENT`. Поза інжектором передайте `client` або `queryClient` і за потреби `httpClient`. Наприкінці викличте `destroy()` для кожного самостійно створеного запиту чи мутації.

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

Функція `transform` отримує всю відповідь і повертає нове значення або проміс. У прикладі `name.data` містить лише ім’я, а `name.response` — початкову відповідь. Якщо ім’я вже є в кеші, його можна прочитати до отримання відповіді.

Кожна функція `transform` має власний запис у кеші. Для однакових перетворень укажіть спільний `uniqKey: 'name'`. Тоді вони використовуватимуть один запис, а ключ буде відомий заздалегідь і під час серверного рендерингу.

Ключ можна обчислювати за спостережуваними полями. Використовуйте значення, сумісні з JSON. З `requestParams` до ключа входить лише кінцева базова URL-адреса. Дані для авторизації залиште в налаштуваннях HTTP-клієнта. Якщо відповідь залежить від облікового запису, додайте до `uniqKey` його ідентифікатор.

Параметр `invalidateEndpoints` визначає, які дані оновити після збереження. З `{ tag: 'Users' }` клієнт позначає як застарілі записи для операцій із тегом `Users` і оновлює активні запити.

- Для відбору доступні `endpoint`, `operationId`, `namespace`, `group`, `tag` і `predicate`. Назви можна задати рядком, масивом або регулярним виразом.
- `'by-tag'` і `'by-group'` вибирають операції зі спільним тегом або групою в тому самому просторі імен.
- З `true` клієнт вибирає операції з тієї самої групи. Якщо групи немає, він використовує теги.

Коли відписується останній активний підписник, клієнт скасовує завантаження. Для скасування запитів мутації викличте `destroy()`. Можна також передати власний `requestParams.signal`.

Для SSR створюйте окремий інжектор на кожен запит. Заздалегідь заповнити кеш можна через `client.setQueryData(getUser.toQueryKey({ id: 1 }), user)`. Компонент прочитає запис під час рендерингу й підпишеться під час монтування. У браузері використовуйте той самий базовий URL і ключ. Для результату `transform` потрібен окремий ключ.

## Посторінкове завантаження через `toInfiniteQuery` {#load-more-pages}

Метод `toInfiniteQuery` використовує [`infiniteQuery`](queries.md#load-pages) і зберігає сторінки з однаковими фільтрами в одному записі кешу. У прикладі `loadMore()` завантажує наступну сторінку, якщо вона є, і об’єднує в один список користувачів з усіх сторінок, що залишилися в кеші.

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

З `mergePageParam: 'query'` клієнт додає поля курсора до параметрів рядка запиту. У прикладі перше завантаження починається з `offset=0`, а кожне наступне збільшує `offset` на кількість отриманих користувачів.

Параметр `maxPages: 5` обмежує кеш п’ятьма сторінками. Після завантаження шостої сторінки `loadMore()` поверне користувачів із другої по шосту сторінку.

Інші варіанти для курсора — `'body'`, `'headers'` та `'params'` верхнього рівня. Для числового курсора передайте функцію на зразок `(params, offset) => ({ ...params, query: { offset } })`. Щоб заздалегідь заповнити кеш, використовуйте `toInfiniteQueryKey`.

## Параметри генератора {#generator-options}

Функція `generateApi` приймає ті самі налаштування, що й `defineConfig`. Вираз `await generateApi(...)` повертає шлях до створеного файлу. Другий аргумент задає базовий каталог для відносних шляхів. За замовчуванням це поточний каталог.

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

Якщо ви ввімкнули `zodContracts`, установіть Zod командою `pnpm add zod@^4.6.7`. В інших випадках згенерований клієнт не імпортує Zod.

Щоб спробувати клієнт без сервера, виконайте `pnpm example:api` у репозиторії xmob. Команда згенерує клієнт, перевірить типи й запустить [локальний приклад](../examples/queries-api/main.ts).

Якщо переходите з `mobx-tanstack-query-api`, імпортуйте конфігурацію з `@xmob/queries-api/cli`, залиште підтримувані параметри з таблиці й повторно згенеруйте клієнт. Зареєструйте провайдери xmob для `QUERY_CLIENT` та `HTTP_CLIENT`. Заповніть кеш за ключами з нового коду.

## Як перевірити запит без сервера {#test-endpoints}

Щоб підмінити відповідь сервера, використовуйте `mockEndpointRequestOnce` із `@xmob/queries-api/testing`. Установіть `vitest` і `msw` як залежності для розробки.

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

У прикладі перший виклик `getUser` повертає дані користувача `Ada`. Блок `finally` відновлює початкову поведінку навіть у разі помилки тесту.

Щоб перевірити повторні спроби, задайте послідовність відповідей через `mockEndpointRequestSequence`. Параметри запиту можна перевірити через `captureEndpointRequestParams`, а виклики `invalidateQueries` — через `captureInvalidations`.

Щоб перевірити сам `fetch`, передайте серверу MSW `mswEndpointHandler(getUser, ({ params }) => ({ id: Number(params.id), name: 'Ada' }))`. Для імітації помилки HTTP використайте `mswEndpointErrorResponse`.
