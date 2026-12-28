# Генерация клиента API {#generating-an-api-client}

`@xmob/queries-api` создаёт по одной TypeScript-функции для каждой операции из OpenAPI или Swagger. Сгенерируем `getUser`, получим HTTP-ответ, а затем используем ту же функцию в модели, которая [кеширует и обновляет данные](queries.md).

## Генерация клиента из файла {#install-and-generate}

Команда `xmob` входит в пакет `@xmob/core`. Для её запуска нужен Node.js 24. Установите генератор в проект, в котором будете выполнять команду.

```sh
pnpm add @xmob/core @xmob/queries @xmob/queries-api
pnpm add -D swagger-typescript-api
```

Сохраните [пример спецификации](../examples/queries-api/openapi.yaml) в `openapi.yaml`. Рядом создайте `api-codegen.config.ts` с настройками ниже и запустите генератор.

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

Результат появится в `src/api/index.ts`. Если генерация завершится ошибкой, предыдущая версия файла сохранится. Другие файлы в этом каталоге генератор не меняет.

По умолчанию команда ищет `api-codegen.config` с расширением `.ts`, `.js`, `.mjs` или `.json`. Пути отсчитываются от файла конфигурации. Указать другой файл можно через `--config` или `-c`.

```sh
pnpm exec xmob generate api --config services/users/api.config.ts
pnpm exec xmob generate --help
```

## Как получить данные пользователя и изменить имя {#use-the-generated-endpoints}

В примере идентификатор пользователя входит в путь, поэтому вызов выглядит так — `getUser({ id: 1 })`. Новое имя передаём в `body`. Для параметров строки запроса есть `query`, для заголовков — `headers`, для настроек Fetch, например `signal`, — `requestParams`. Замените `https://api.example.com` адресом своего сервера.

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

Вызовы `getUser(params)` и `getUser.request(params)` возвращают промис с `HttpResponse`. Данные пользователя лежат в `data`, код ответа и заголовки — в `status` и `headers`. В `originalResponse` доступен исходный ответ Fetch.

Если сервер вернёт статус ошибки, промис будет отклонён с объектом `HttpResponse` и полем `error`. В блоке `catch` проверка `isHttpBadResponse(error, 404)` поможет отличить отсутствующего пользователя от сбоя сети или ошибки валидации.

Без провайдера `HTTP_CLIENT` прямой вызов использует встроенный `fetch`. В `HttpClient` можно задать общие `baseUrl` и `baseApiParams`, передать свою реализацию `fetch` или асинхронный `interceptor(params)`, который вернёт новые параметры запроса. Значение `baseUrl` у конкретного запроса имеет приоритет и перед настройкой клиента, и перед адресом сервера из спецификации.

## Загрузка профиля при смене пользователя {#reactive-reads-and-writes}

Модель `Profile` ждёт, пока появится `props.id`, и берёт из ответа только имя пользователя. При создании запрос и мутация запоминают HTTP-клиент и ближайший `QUERY_CLIENT`. При следующей загрузке они используют те же клиенты.

Вне инжектора передайте `client` или `queryClient` и при необходимости `httpClient`. В конце работы вызовите `destroy()` у каждого запроса и мутации, которые создали самостоятельно.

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

**Когда загружать данные.** Если `params` возвращает `null`, `undefined` или `false`, запрос отписывается от записи в кеше. С `enabled: false` подписка сохраняется, но автоматическая загрузка приостанавливается. `update(options)` меняет только переданные настройки, а `start(params)` задаёт параметры и запускает запрос заново.

**Что попадает в кеш.** `transform` получает весь ответ и может вернуть промис. Результат преобразования попадает в `data`. Поле `response` хранит последний исходный ответ, который получил именно этот запрос. Если данные уже были в кеше, `data` может заполниться раньше `response`.

**Когда у запросов общий кеш.** По умолчанию у каждой функции `transform` своя запись в кеше. Задайте `uniqKey: 'name'` для одинаковых преобразований. Тогда они смогут использовать одну запись, а ключ будет известен заранее для SSR.

Если данные зависят от аккаунта, включите в ключ его идентификатор. Ключ можно вычислить по наблюдаемым полям. Используйте значения, совместимые с JSON. Из `requestParams` в ключ входит только итоговый базовый URL. Данные для авторизации оставьте в настройках HTTP-клиента.

**После сохранения.** После успешной записи срабатывает `invalidateEndpoints`. В примере он помечает запросы с тегом `Users` устаревшими. Для отбора есть `endpoint`, `operationId`, `namespace`, `group`, `tag` и `predicate`. Имена задают строкой, массивом или регулярным выражением. Значения `'by-tag'` и `'by-group'` выбирают операции с тем же тегом или группой в одном пространстве имён. При `true` сначала учитывается группа, затем теги.

**Отмена.** Клиент отменяет загрузку, когда от неё отписались все потребители. При уничтожении мутации отменяются её активные запросы. Можно также передать свой `requestParams.signal`.

Для SSR создавайте инжектор на каждый запрос. Чтобы заранее положить в кеш полный профиль, вызовите в этом инжекторе `client.setQueryData(getUser.toQueryKey({ id: 1 }), user)`. Компонент прочитает запись при рендеринге и подпишется при монтировании. Используйте в браузере тот же базовый URL и ключ. Для результата преобразования, например имени из предыдущего примера, нужен свой ключ.

## Кнопка «Загрузить ещё» {#load-more-pages}

В основе `toInfiniteQuery` лежит [`infiniteQuery`](queries.md#load-pages). Страницы с одинаковыми фильтрами хранятся в одной записи кеша. В нашем списке `offset` указывает серверу, с какой строки начать следующую страницу.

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

`mergePageParam: 'query'` добавляет поля объекта курсора к параметрам строки запроса. Можно выбрать `'body'`, `'headers'` или верхний уровень `'params'`. Если курсор — число, передайте функцию, например `(params, offset) => ({ ...params, query: { offset } })`. Для предварительного заполнения кеша страниц получите ключ через `toInfiniteQueryKey`.

## Параметры генератора {#generator-options}

Из скрипта можно вызвать `generateApi` с теми же настройками, что и у `defineConfig`. Функция вернёт путь к созданному файлу. Вторым аргументом можно передать каталог, от которого отсчитываются относительные пути. По умолчанию это текущий каталог.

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
| `filterEndpoints`    | Отбирает идентификаторы операций по строке, списку или регулярному выражению. Можно передать функцию, которая получит разобранный маршрут. |
| `formatEndpointName` | Принимает предложенное имя и разобранный маршрут. Верните уникальный идентификатор TypeScript.                                             |
| `zodContracts: true` | Генерирует схемы Zod для проверки параметров перед отправкой и данных успешного ответа.                                                    |

Для проверки по схемам установите Zod командой `pnpm add zod@^4.6.7`. Только в этом режиме сгенерированный клиент импортирует Zod. Чтобы попробовать его без сервера, запустите `pnpm example:api` в репозитории xmob. Команда сгенерирует клиент, проверит типы и запустит [локальный пример](../examples/queries-api/main.ts).

При переходе с `mobx-tanstack-query-api` смените импорт в конфигурации на `@xmob/queries-api/cli`. Оставьте нужные параметры из таблицы и заново сгенерируйте клиент. Зарегистрируйте провайдеры xmob для `QUERY_CLIENT` и `HTTP_CLIENT`. Заполняйте кеш по ключам из нового кода.

## Как протестировать запрос без сервера {#test-endpoints}

Установите `vitest` и `msw` в зависимости для разработки. В этом тесте с помощью `@xmob/queries-api/testing` подменим ответ на один запрос и получим пользователя Ada.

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

Для проверки повторных попыток задайте последовательность ответов через `mockEndpointRequestSequence`. Отправленные данные можно проверить через `captureEndpointRequestParams`, а изменения кеша — через `captureInvalidations`.

Чтобы тест прошёл и через `fetch`, передайте серверу MSW обработчик `mswEndpointHandler(getUser, ({ params }) => ({ id: Number(params.id), name: 'Ada' }))`. Для имитации ошибки HTTP есть `mswEndpointErrorResponse`.
