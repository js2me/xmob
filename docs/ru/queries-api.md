# Генерация клиента API {#generating-an-api-client}

Пакет `@xmob/queries-api` создаёт функцию TypeScript для каждой операции из OpenAPI или Swagger. Для разового запроса вызовите функцию напрямую. Чтобы использовать ответ в нескольких компонентах, [сохраните данные в кеше](queries.md) через `toQuery`.

## Генерация клиента из файла {#install-and-generate}

Команда `xmob` входит в пакет `@xmob/core`. Для запуска примера используйте Node.js 24. В каталоге проекта установите зависимости.

```sh
pnpm add @xmob/core @xmob/queries @xmob/queries-api
pnpm add -D swagger-typescript-api
```

Сохраните [пример спецификации](../examples/queries-api/openapi.yaml) в файл `openapi.yaml`. Рядом создайте файл `api-codegen.config.ts` с настройками генератора.

```ts
import { defineConfig } from '@xmob/queries-api/cli';

export default defineConfig({
  input: './openapi.yaml',
  output: './src/api',
  groupBy: 'tag',
  namespace: 'api',
});
```

Запустите генератор из каталога с конфигурацией.

```sh
pnpm exec xmob generate api
```

Команда создаст `src/api/index.ts` с функциями `getUsers`, `getUser` и `updateUser`. Если генерация завершится ошибкой, предыдущая версия файла сохранится. Остальные файлы в каталоге генератор не меняет.

По умолчанию команда ищет в текущем каталоге `api-codegen.config` с расширением `.ts`, `.js`, `.mjs` или `.json`. Другой файл можно указать через `--config` или `-c`. Генератор отсчитывает относительные пути от каталога с настройками.

```sh
pnpm exec xmob generate api --config services/users/api.config.ts
pnpm exec xmob generate --help
```

## Вызов сгенерированных функций {#use-the-generated-endpoints}

В примере `getUser({ id: 1 })` отправляет `GET /users/1`. Вызов `save.mutate` меняет имя пользователя на `Lin`, после чего клиент заново загружает профиль. Замените `https://api.example.com` адресом своего сервера.

Параметры пути, например `id`, передавайте на верхнем уровне объекта. Тело запроса укажите в `body`, строку запроса — в `query`, заголовки — в `headers`. Настройки `fetch`, например `signal`, передайте в `requestParams`.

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

Вызовы `getUser(params)` и `getUser.request(params)` возвращают промис с объектом `HttpResponse`. Поле `data` содержит тело ответа, `status` — HTTP-статус, `headers` — заголовки, а `originalResponse` — исходный объект `Response`.

Если сервер ответил с ошибкой, `await getUser(params)` выбросит `HttpResponse` с телом ошибки в поле `error`. В блоке `catch` вызовите `isHttpBadResponse(error, 404)`, чтобы отличить HTTP 404 от сетевых ошибок и ошибок проверки данных.

По умолчанию клиент использует встроенный `fetch`. Чтобы задать общие настройки, зарегистрируйте `HttpClient` по токену `HTTP_CLIENT`. Клиент принимает `baseUrl`, `baseApiParams`, собственную реализацию `fetch` и функцию `interceptor(params)`, которая возвращает новые параметры запроса или промис с ними.

Клиент сначала проверяет `requestParams.baseUrl`, затем свой `baseUrl`. Если ни один адрес не задан, он использует адрес сервера из спецификации.

## Реактивные параметры запроса и мутации {#reactive-reads-and-writes}

Запрос `name` в модели `Profile` загружает имя пользователя, когда появляется или меняется `props.id`. Для повторной загрузки xmob использует те же клиенты, которые получил по токенам `HTTP_CLIENT` и `QUERY_CLIENT`.

Если вы создаёте запросы и мутации без инжектора, передайте `client` или `queryClient` и при необходимости `httpClient`. В конце работы вызовите `destroy()` у каждого запроса и мутации.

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

Если `params` возвращает `null`, `undefined` или `false`, запрос отписывается от кеша. Чтобы приостановить загрузку и сохранить подписку, укажите `enabled: false`. Метод `update(options)` меняет только переданные настройки, а `start(params)` задаёт параметры и запускает загрузку.

Функция `transform` получает весь ответ и возвращает новое значение или промис. В примере `name.data` содержит только имя, а `name.response` — исходный ответ. Если имя уже есть в кеше, его можно прочитать до получения ответа.

У каждой функции `transform` своя запись в кеше. Для одинаковых преобразований укажите общий `uniqKey: 'name'`. Тогда они будут использовать одну запись, а ключ будет известен заранее и при серверном рендеринге.

Ключ можно вычислять по наблюдаемым полям. Используйте значения, совместимые с JSON. Из `requestParams` в ключ входит только итоговый базовый URL. Данные для авторизации оставьте в настройках HTTP-клиента. Если ответ зависит от учётной записи, включите в `uniqKey` её идентификатор.

Параметр `invalidateEndpoints` определяет, какие данные обновить после сохранения. С `{ tag: 'Users' }` клиент помечает как устаревшие записи для операций с тегом `Users` и обновляет активные запросы.

- Для отбора доступны `endpoint`, `operationId`, `namespace`, `group`, `tag` и `predicate`. Имена можно задать строкой, массивом или регулярным выражением.
- `'by-tag'` и `'by-group'` выбирают операции с общим тегом или группой в том же пространстве имён.
- При `true` клиент выбирает операции из той же группы. Если группы нет, он использует теги.

Когда отписывается последний активный подписчик, клиент отменяет загрузку. Для отмены запросов мутации вызовите `destroy()`. Можно также передать свой `requestParams.signal`.

При серверном рендеринге создавайте отдельный инжектор для каждого запроса. Чтобы заранее заполнить кеш, вызовите `client.setQueryData(getUser.toQueryKey({ id: 1 }), user)`. Компонент прочитает данные при рендеринге и подпишется на обновления при монтировании. В браузере используйте тот же базовый URL и тот же ключ. Для результата `transform` нужен отдельный ключ.

## Постраничная загрузка через `toInfiniteQuery` {#load-more-pages}

Метод `toInfiniteQuery` использует [`infiniteQuery`](queries.md#load-pages) и хранит страницы с одинаковыми фильтрами в одной записи кеша. В примере `loadMore()` загружает следующую страницу, если она есть, и объединяет в один список пользователей со всех страниц, которые остались в кеше.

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

При `mergePageParam: 'query'` клиент добавляет поля курсора к параметрам строки запроса. В примере первая загрузка начинается с `offset=0`, а каждая следующая увеличивает `offset` на число полученных пользователей.

Параметр `maxPages: 5` ограничивает кеш пятью страницами. После загрузки шестой страницы `loadMore()` вернёт пользователей со второй по шестую страницу.

Чтобы передать поля курсора в теле запроса, заголовках или на верхнем уровне, выберите `'body'`, `'headers'` или `'params'`. Если курсор — число, передайте функцию, например `(params, offset) => ({ ...params, query: { offset } })`. Чтобы заранее заполнить кеш страниц, получите ключ через `toInfiniteQueryKey`.

## Параметры генератора {#generator-options}

Функция `generateApi` принимает те же настройки, что и `defineConfig`. Выражение `await generateApi(...)` возвращает путь к созданному файлу. Второй аргумент задаёт каталог для относительных путей. По умолчанию это текущий каталог.

```ts
import { generateApi } from '@xmob/queries-api/cli';

await generateApi({
  input: 'https://api.example.com/openapi.json',
  output: './src/api',
  filterEndpoints: ({ raw }) => raw.tags?.includes('Users') ?? false,
  formatEndpointName: (name) => (name === 'patchUser' ? 'updateUser' : name),
});
```

| Параметр             | Назначение                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `input`              | Локальный файл JSON или YAML, HTTP(S)-адрес или объект спецификации                                                                        |
| `output`             | Каталог для сгенерированного `index.ts`                                                                                                    |
| `groupBy: 'tag'`     | Группирует операции по первому тегу. Операции без тегов попадают в `other`.                                                                |
| `namespace`          | Даёт доступ к операциям через объект, например `api.users.getUser`. Именованные импорты тоже работают.                                     |
| `filterEndpoints`    | Отбирает операции по их идентификаторам. Передайте строку, список, регулярное выражение или функцию, которая проверит разобранный маршрут. |
| `formatEndpointName` | Принимает предложенное имя и разобранный маршрут. Верните уникальный идентификатор TypeScript.                                             |
| `zodContracts: true` | Генерирует схемы Zod для проверки параметров перед отправкой и данных успешного ответа.                                                    |

Если вы включили `zodContracts`, установите Zod командой `pnpm add zod@^4.6.7`. В остальных случаях сгенерированный клиент не импортирует Zod.

Чтобы попробовать клиент без сервера, запустите `pnpm example:api` в репозитории xmob. Команда сгенерирует клиент, проверит типы и запустит [локальный пример](../examples/queries-api/main.ts).

При переходе с `mobx-tanstack-query-api` смените импорт в конфигурации на `@xmob/queries-api/cli`. Оставьте нужные параметры из таблицы и заново сгенерируйте клиент. Зарегистрируйте провайдеры xmob для `QUERY_CLIENT` и `HTTP_CLIENT`. Заполняйте кеш по ключам из нового кода.

## Как протестировать запрос без сервера {#test-endpoints}

Чтобы подменить ответ сервера, используйте `mockEndpointRequestOnce` из `@xmob/queries-api/testing`. Установите `vitest` и `msw` как зависимости для разработки.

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

В примере первый вызов `getUser` возвращает данные пользователя `Ada`. Блок `finally` восстанавливает исходное поведение даже при ошибке теста.

Чтобы проверить повторные попытки, задайте последовательность ответов через `mockEndpointRequestSequence`. Параметры запроса можно проверить через `captureEndpointRequestParams`, а вызовы `invalidateQueries` — через `captureInvalidations`.

Чтобы проверить и отправку запроса через `fetch`, передайте серверу MSW обработчик `mswEndpointHandler(getUser, ({ params }) => ({ id: Number(params.id), name: 'Ada' }))`. Для имитации ошибки HTTP используйте `mswEndpointErrorResponse`.
