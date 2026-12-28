# Запросы и мутации {#queries-and-mutations}

Название проекта может понадобиться и в шапке страницы, и в карточке. Если оба компонента одновременно запросят один проект, `@xmob/queries` может отправить один запрос и передать ответ обоим. Для этого у компонентов должны совпадать ключ запроса и клиент `QueryClient`. У каждого клиента свой кеш.

```sh
npm install @xmob/core @xmob/queries
```

## Как загрузить проект и отправить его в архив {#load-a-project}

Карточка ниже загружает проект через `query` и отправляет `PATCH` через `mutation`. В [модели компонента](models.md) обе функции ищут клиент через ближайший инжектор. По умолчанию корневой инжектор создаёт его при первом обращении. Для общего кеша у независимых деревьев компонентов укажите один [родительский инжектор](models.md#component-options). Чтения в JSX для React и Solid отслеживает [плагин Vite](vite.md).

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

Выведите `<ProjectCard id={42} />` и нажмите **Archive**. Допустим, вы открыли проект 43 до ответа сервера. Карточка уже читает данные по ключу `['project', 43]`, но в `onSuccess` придёт идентификатор, который вы передали в `mutate`. Обновятся данные проекта 42, а список проектов получит команду перезагрузиться.

Ключ запроса — массив значений, совместимых с JSON. Включите в него всё, от чего зависит выбор данных, например аккаунт, номер проекта и фильтры. Порядок полей внутри объекта не важен. Паролям и токенам доступа в ключе места нет.

## Загрузка и обновление данных {#control-loading}

- Для постоянного ключа передайте объект параметров. Если ключ зависит от пропсов, передайте функцию. Пока данных для запроса не хватает, возвращайте `null`. Если ключ известен, отложить загрузку можно через `enabled: false`.
- Передайте `signal` в `fetch`. Тогда клиент сможет отменить запрос, когда отпишется последний компонент. Запоздавший ответ отменённого запроса не перезапишет свежие данные.
- `staleTime` задаёт срок актуальности данных. В примере это 30 секунд, по умолчанию — `0`. Параметр `gcTime` определяет, сколько хранить запись, которой уже никто не пользуется. По умолчанию это пять минут. Оба значения указывают в миллисекундах.
- Для экрана первой загрузки проверяйте `isLoading`. Для индикатора, который должен появляться и при фоновом обновлении, подойдёт `isFetching`. Вызов `refetch()` запрашивает данные заново, а `invalidate()` помечает текущую запись устаревшей.
- Для замены данных в кеше вызовите `setData(next)` или `setData(previous => next)`. Несохранённые правки удобно держать в [наблюдаемых полях](stores.md).

**Если запустить два сохранения подряд**, у каждого вызова `mutate(variables)` будет свой промис и свои колбэки `onSuccess`, `onError` и `onSettled`. Обработайте отклонение промиса, даже если показываете `error` в интерфейсе. Поля `data` и `error` относятся к последнему вызову, а `isPending` остаётся истинным, пока не завершатся все вызовы. Чтобы убрать результат с экрана, вызовите `reset()`.

При уничтожении мутации срабатывает сигнал отмены. К этому моменту сервер уже мог сохранить изменения.

## Постраничная загрузка списка {#load-pages}

`infiniteQuery` добавляет страницы к уже загруженному списку. Ключ задаёт сам список и фильтры, а `pageParam` указывает, какую страницу загрузить. Для постраничного и обычного запросов нужны разные ключи, так как они хранят данные в разном формате.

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

Каждой странице в `data.pages` соответствует курсор в `data.pageParams`. Когда страницы в выбранном направлении закончатся, верните из функции расчёта курсора `null` или `undefined`. Чтобы вернуться назад, проверьте `hasPreviousPage` и вызовите `fetchPreviousPage()`. Для каждого направления есть свои флаги загрузки и ошибок, например `isFetchingNextPage` и `isFetchNextPageError`.

С `maxPages: 3` при загрузке четвёртой страницы из кеша уйдёт первая. Если вернуться к первой, из кеша уйдёт четвёртая. Чтобы хранить все страницы, пропустите `maxPages` или укажите ноль.

Обновление начинается с первого из сохранённых курсоров и дальше следует по новым курсорам из ответов. Старые страницы остаются на экране до успешной загрузки всей последовательности. Одновременные обращения по одному ключу используют общий запрос.

Если у сервера есть спецификация OpenAPI, можно [сгенерировать клиент](queries-api.md) и вызвать у нужной операции `.toInfiniteQuery()`.

## Запросы без инжектора {#use-an-explicit-client}

Передайте один `client` напрямую в `query` и `mutation`. Даже внутри модели явно указанный клиент имеет приоритет. Пример ниже работает без сервера. После добавления Lin список пользователей обновится, и в консоли появятся оба имени.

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

`getQueryData(key)` возвращает данные из кеша. Через `getQueryState(key)` можно узнать и состояние запроса. Если результат нужен сразу, вызовите `fetchQuery({ key, fn })`. Чтобы заранее загрузить данные для следующего экрана, вызовите `prefetchQuery({ key, fn })`.

Для работы с несколькими записями укажите начало ключа, функцию отбора или оба условия. Для точного совпадения ключа передайте `exact: true`.

```ts
import type { QueryClient } from '@xmob/queries';

async function refresh(client: QueryClient, accountId: string) {
  await client.invalidateQueries(['projects', accountId]);
  await client.refetchQueries(['profile', accountId], { exact: true });
  await client.cancelQueries(({ key }) => key[0] === 'search');
  client.removeQueries(['drafts'], { predicate: ({ key }) => key[1] === accountId });
}
```

`invalidateQueries` помечает все найденные записи устаревшими и обновляет активные запросы. `refetchQueries` перезагружает только записи с активным запросом, у которого разрешена загрузка. `clear()` очищает весь кеш.

## Когда нужен отдельный кеш {#choose-the-cache-lifetime}

При размонтировании компонента его модель освобождает свои запросы и мутации. Другие компоненты могут продолжать пользоваться общим кешем. У кого будет доступ к этому кешу, зависит от места регистрации `QUERY_CLIENT`. Чтобы выделить [модулю](modules.md) или тесту отдельный кеш, зарегистрируйте токен в дочернем инжекторе.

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

Если приложение и модуль используют одну копию `@xmob/queries`, модуль унаследует клиент приложения. Если у каждого своя копия пакета, их токены `QUERY_CLIENT` будут разными объектами. Передайте клиент в модуль и зарегистрируйте его с токеном модуля через `{ provide: QUERY_CLIENT, useValue: hostClient }`.

При [серверном рендеринге](ssr.md) создавайте корневой инжектор на каждый запрос. Заполните кеш на сервере перед рендерингом, а в браузере — теми же данными перед гидратацией. Компонент сможет прочитать их сразу. Автоматические запросы начнутся при монтировании. Если вы передали клиент через `useValue`, вам и нужно вызвать его `destroy()`.

Для собственного кеша можно унаследовать `BaseQueryClient` или реализовать интерфейс `QueryClient`. Метод `subscribe(options, listener)` должен синхронно передать текущее состояние, сообщать об изменениях и вернуть функцию отписки.
