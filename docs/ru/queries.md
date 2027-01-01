# Запросы и мутации {#queries-and-mutations}

Загружайте данные с сервера через `query`, а сохраняйте изменения через `mutation`. В `@xmob/queries` у каждого `QueryClient` свой кеш. Компоненты с общим клиентом и одинаковым ключом читают одну запись кеша. Если загрузка уже идёт, они ждут один ответ.

```sh
npm install @xmob/core @xmob/queries
```

## Запросы и мутации в модели компонента {#load-a-project}

В примере `ProjectCard` загружает проект по `props.id`. При нажатии **Archive** мутация отправляет `PATCH`, обновляет карточку проекта по ответу сервера и запрашивает свежие данные для открытых списков проектов.

В [модели компонента](models.md) `query` и `mutation` получают клиент из ближайшего инжектора, в котором зарегистрирован `QUERY_CLIENT`. По умолчанию клиент создаётся в корневом инжекторе. Чтобы разные деревья компонентов использовали общий кеш, укажите один [родительский инжектор](models.md#component-options). Для обновления JSX подключите [плагин Vite](vite.md).

```tsx
import { component } from '@xmob/core';
import { query, mutation } from '@xmob/queries';

type Project = { id: number; name: string; archived: boolean };

async function request(id: number, init: RequestInit): Promise<Project> {
  const response = await fetch(`/api/projects/${id}`, init);
  if (!response.ok) throw new Error(response.statusText);
  return response.json();
}

class ProjectModel {
  constructor(readonly props: { id: number }) {}

  project = query(() => {
    const { id } = this.props;
    return {
      key: ['project', id],
      fn: ({ signal }) => request(id, { signal }),
      staleTime: 30_000,
    };
  });

  archive = mutation(
    (id: number, { signal }) =>
      request(id, {
        signal,
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ archived: true }),
      }),
    {
      onSuccess(project, id, { client }) {
        client.setQueryData(['project', id], project);
        return client.invalidateQueries(['projects']);
      },
    },
  );
}

export const ProjectCard = component(ProjectModel, ({ project, archive }) => (
  <section>
    <h2>{project.data?.name}</h2>
    {project.isLoading && <p>Loading…</p>}
    {project.isError && <p>Could not load the project.</p>}
    <button
      disabled={!project.data || project.data.archived || archive.isPending}
      onClick={() => {
        const item = project.data;
        if (item) archive.mutate(item.id).catch(console.error);
      }}
    >
      Archive
    </button>
    {archive.isError && <p>Could not archive the project.</p>}
  </section>
));
```

В `onSuccess` составляйте ключ `['project', id]` из `id`, переданного в `mutate`. К моменту ответа пользователь может открыть другой проект, и тогда `props.id` будет указывать на него.

Ключ запроса — массив значений, совместимых с JSON. Включите в него все параметры, от которых зависит результат. Порядок полей объекта не важен, а порядок элементов массива имеет значение. Не добавляйте в ключ пароли и токены доступа.

## Загрузка и обновление данных {#control-loading}

- Если ключ постоянный, передайте в `query` объект настроек. Если он зависит от пропсов, передайте функцию. Пока обязательного параметра нет, возвращайте `null`. Чтобы подписаться на известный ключ, но отложить загрузку, укажите `enabled: false`.
- Передайте `signal` в `fetch`. Когда отпишется последний активный подписчик, клиент отменит запрос. Запоздалый ответ не заменит свежие данные.
- Параметр `staleTime` задаёт срок актуальности данных в миллисекундах. В примере это 30 секунд, по умолчанию — `0`. Параметр `gcTime` задаёт срок хранения записи без подписчиков, по умолчанию `300_000` мс (пять минут).
- Пока `isLoading` равен `true`, показывайте индикатор первой загрузки. Чтобы отображать его и при фоновом обновлении, используйте `isFetching`.
- Чтобы запросить данные заново, вызовите `refetch()`. Вызов `invalidate()` помечает запись как устаревшую и обновляет её для подписчиков с включённой автоматической загрузкой.
- Чтобы заменить данные в кеше, вызовите `setData(next)` или `setData(previous => next)`. Несохранённые правки удобно хранить в [наблюдаемых полях](stores.md).

При двух сохранениях подряд у каждого вызова `mutate(variables)` свой промис и свои обработчики `onSuccess`, `onError` и `onSettled`. Обработайте ошибку промиса, даже если показываете `error` в интерфейсе.

Поля `data` и `error` относятся к последнему вызову. Флаг `isPending` остаётся равным `true`, пока не завершатся все вызовы. Чтобы убрать результат с экрана, вызовите `reset()`.

При вызове `destroy()` мутация отправляет сигнал отмены. К этому моменту сервер уже мог сохранить изменения.

## Постраничная загрузка списка {#load-pages}

Метод `infiniteQuery` добавляет страницы к загруженному списку. В ключ включите название списка и фильтры. Параметр `pageParam` указывает, какую страницу загрузить. У `infiniteQuery` и `query` разные форматы данных, поэтому им нужны разные ключи.

```ts
import { createQueryClient, infiniteQuery } from '@xmob/queries';

const client = createQueryClient();
const list = infiniteQuery({
  client,
  key: ['users', 'pages'],
  initialPageParam: 0,
  maxPages: 3,
  async fn({ pageParam, signal }): Promise<string[]> {
    const response = await fetch('/users?offset=' + pageParam, { signal });
    if (!response.ok) throw new Error(response.statusText);
    return response.json();
  },
  getNextPageParam: (last, _, offset) => (last.length ? offset + last.length : null),
  getPreviousPageParam: (_, __, offset) => (offset > 0 ? Math.max(0, offset - 20) : null),
});

try {
  await list.refetch();
  if (list.hasNextPage) await list.fetchNextPage();
  console.log(list.data?.pages.flat());
} finally {
  list.destroy();
  client.destroy();
}
```

Первая страница начинается с позиции `0`. Для следующей страницы `getNextPageParam` прибавляет к текущей позиции число полученных строк. Если страница пустая, функция возвращает `null`.

У каждой страницы `data.pages[i]` свой курсор `data.pageParams[i]`. Когда страницы закончатся, верните из функции расчёта курсора `null` или `undefined`. Чтобы вернуться назад, проверьте `hasPreviousPage` и вызовите `fetchPreviousPage()`. У каждого направления свои флаги загрузки и ошибок, например `isFetchingNextPage` и `isFetchNextPageError`.

При `maxPages: 3` клиент хранит в кеше до трёх страниц. Загрузив четвёртую, он удалит первую. Если снова загрузить первую, клиент удалит четвёртую. Чтобы хранить все страницы, пропустите `maxPages` или задайте ноль.

При обновлении списка клиент начинает с первого курсора в кеше, затем вычисляет следующие курсоры по свежим данным. Старые страницы остаются на экране до полной загрузки новых. Если одновременно обновить список в двух компонентах с одним ключом и клиентом, он загрузится один раз.

Если у сервера есть спецификация OpenAPI, можно [сгенерировать клиент](queries-api.md) и вызвать у нужной операции `.toInfiniteQuery()`.

## Запросы без инжектора {#use-an-explicit-client}

Передайте один `client` в `query` и `mutation`. Явно указанный клиент имеет приоритет и в модели. В примере `add.mutate('Lin')` добавляет имя в локальный массив, а `invalidateQueries` обновляет `users.data` без обращения к серверу.

```ts
import { createQueryClient, mutation, query } from '@xmob/queries';

const client = createQueryClient({
  defaultOptions: { queries: { staleTime: 30_000, gcTime: 300_000 } },
});
const names = ['Ada'];
const users = query({ client, key: ['users'], fn: async () => [...names] });
const add = mutation(async (name: string) => names.push(name), {
  client,
  onSuccess: () => client.invalidateQueries(['users']),
});

try {
  await add.mutate('Lin');
  console.log(users.data); // ['Ada', 'Lin']
} finally {
  add.destroy();
  users.destroy();
  client.destroy();
}
```

## Работа с записями кеша {#work-with-cached-entries}

Метод `getQueryData(key)` возвращает данные из кеша, а `getQueryState(key)` — полное состояние запроса. Если нужны актуальные данные, дождитесь `fetchQuery({ key, fn })`. Для предварительной загрузки вызовите `prefetchQuery({ key, fn })`.

Чтобы выбрать несколько записей, укажите начало ключа, функцию отбора или оба условия. Для точного совпадения передайте `exact: true`.

```ts
import type { QueryClient } from '@xmob/queries';

async function refresh(client: QueryClient, accountId: string) {
  await client.invalidateQueries(['projects', accountId]);
  await client.refetchQueries(['profile', accountId], { exact: true });
  await client.cancelQueries(({ key }) => key[0] === 'search');
  client.removeQueries(['drafts'], { predicate: ({ key }) => key[1] === accountId });
}
```

В примере `refresh` выполняет четыре операции.

- `invalidateQueries` помечает данные проектов как устаревшие и обновляет их для активных подписчиков.
- `refetchQueries` обновляет только профиль с указанным ключом, если у него есть активные подписчики с включённой загрузкой.
- `cancelQueries` отменяет все текущие поисковые запросы.
- `removeQueries` удаляет из кеша черновики выбранной учётной записи.

Чтобы очистить весь кеш, вызовите `clear()`.

## Когда нужен отдельный кеш {#choose-the-cache-lifetime}

Когда компонент размонтируется, xmob останавливает его запросы и мутации. Другие компоненты продолжают пользоваться общим кешем. Чтобы выделить [модулю](modules.md) или тесту отдельный кеш, зарегистрируйте провайдер `QUERY_CLIENT` в дочернем инжекторе.

```ts
import { createInjector } from '@xmob/core';
import { createQueryClient, QUERY_CLIENT } from '@xmob/queries';

const root = createInjector();
const panel = root.createChild([
  { provide: QUERY_CLIENT, useFactory: () => createQueryClient() },
]);
const client = panel.get(QUERY_CLIENT);
client.setQueryData(['project', 42], { id: 42, name: 'Demo', archived: false });
panel.destroy();
root.destroy();
```

Вызов `panel.destroy()` освобождает клиент панели вместе с кешем. Если приложение и модуль используют одну копию `@xmob/queries`, по умолчанию модуль наследует клиент приложения.

Если приложение и модуль собраны с разными копиями пакета, их токены `QUERY_CLIENT` тоже различаются. Передайте клиент приложения в модуль и зарегистрируйте его с токеном модуля через `{ provide: QUERY_CLIENT, useValue: hostClient }`.

При [серверном рендеринге](ssr.md) создавайте корневой инжектор на каждый запрос. Заполните кеш на сервере перед рендерингом, а в браузере — теми же данными перед гидратацией. Компонент сразу прочитает данные. Автоматические запросы начнутся при монтировании.

Если вы передали клиент через `useValue`, в конце работы вызовите `client.destroy()` самостоятельно.

Чтобы изменить поведение кеша, создайте подкласс `BaseQueryClient` или реализуйте интерфейс `QueryClient`. Метод `subscribe(options, listener)` должен синхронно передать обработчику текущее состояние, сообщать об изменениях и вернуть функцию отписки.
