# Запити й мутації {#queries-and-mutations}

Назва проєкту може бути і в заголовку сторінки, і в картці. Якщо обидва компоненти запитують той самий проєкт одночасно, `@xmob/queries` може надіслати один запит і передати результат обом. Для цього потрібні однаковий ключ запиту й той самий `QueryClient`. Кожен клієнт має власний кеш.

```sh
npm install @xmob/core @xmob/queries
```

## Завантаження й архівування проєкту {#load-a-project}

Картка нижче завантажує проєкт через `query` і надсилає `PATCH` через `mutation`. У [моделі компонента](models.md) обидві функції шукають клієнт через найближчий інжектор. За замовчуванням кореневий інжектор створює його при першому зверненні. Щоб дерева компонентів мали спільний кеш, передайте їм той самий [батьківський інжектор](models.md#component-options). [Плагін Vite](vite.md) відстежує читання в JSX і для React, і для Solid.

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

Виведіть `<ProjectCard id={42} />` і натисніть **Archive**. Припустімо, ви відкрили проєкт 43 до відповіді сервера. Картка вже читає `['project', 43]`, а `onSuccess` використовує ідентифікатор, переданий у `mutate`. Тож він оновить проєкт 42 і запросить оновлення списку проєктів.

Ключем слугує масив значень JSON. Додайте все, що впливає на результат, зокрема обліковий запис, ідентифікатор проєкту й фільтри. Порядок полів об’єкта неважливий. Не включайте в ключі дані для автентифікації.

## Завантаження й оновлення даних {#control-loading}

- Для сталого ключа передавайте параметри об’єктом, а якщо ключ залежить від пропсів — функцією. Поки бракує вхідних даних, повертайте `null`. Якщо ключ уже відомий, призупиніть завантаження за допомогою `enabled: false`.
- Передайте `signal` у `fetch`. Клієнт зможе скасувати запит, коли відпишеться останній підписник. Навіть якщо відповідь на скасований запит надійде пізніше, вона не перезапише нові дані.
- `staleTime` визначає, як довго результат вважається актуальним. У прикладі це 30 секунд, типове значення — `0`. `gcTime` визначає, як довго зберігати невикористаний запис у кеші, за замовчуванням п’ять хвилин. Обидва значення вказують у мілісекундах.
- Для екрана першого завантаження використовуйте `isLoading`, а для індикатора оновлення, зокрема у фоні, — `isFetching`. Метод `refetch()` запитує нові дані, а `invalidate()` позначає поточний запис як застарілий.
- Замініть дані в кеші через `setData(next)` або `setData(previous => next)`. Незбережені зміни тримайте у [спостережуваних полях](stores.md).

**Що буде, якщо два збереження накладуться?** Кожен виклик `mutate(variables)` має свій проміс і власні обробники `onSuccess`, `onError` та `onSettled`. Обробляйте відхилення промісу, навіть якщо інтерфейс показує `error`. Значення `data` і `error` стосуються останнього виклику. Прапорець `isPending` залишається true до завершення всіх викликів. Метод `reset()` очищає показаний результат.

Знищення мутації активує її сигнал скасування. Сервер на цей момент уже міг застосувати зміну.

## Посторінкове завантаження списку {#load-pages}

`infiniteQuery` додає сторінки до наявного списку. Ключ визначає список і фільтри, а `pageParam` — сторінку для завантаження. Для посторінкового списку використовуйте окремий ключ, бо структура результату відрізняється від звичайного запиту.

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

Кожному елементу `data.pages` відповідає курсор у `data.pageParams`. Щоб припинити рух у певному напрямку, поверніть `null` або `undefined` із відповідної функції курсора. Перевірте `hasPreviousPage` перед викликом `fetchPreviousPage()`. Кожен напрямок має власні прапорці стану, наприклад `isFetchingNextPage` та `isFetchNextPageError`.

З `maxPages: 3` завантаження четвертої сторінки вилучить першу. Якщо знову завантажити першу, зникне четверта. Щоб зберегти всі сторінки, пропустіть `maxPages` або задайте нуль.

Оновлення починається з першого збереженого курсора й далі йде за новими курсорами. Старі сторінки видно до успішного завершення всього оновлення. Одночасні завантаження за одним ключем використовують спільний запит.

Якщо сервер має специфікацію OpenAPI, можна [згенерувати клієнт](queries-api.md) і викликати `.toInfiniteQuery()` для кінцевої точки.

## Запити без інжектора {#use-an-explicit-client}

Передайте `client` безпосередньо в `query` і `mutation`. Явно переданий клієнт має пріоритет навіть у моделі. Приклад працює без сервера. Додавання Lin позначить список користувачів як застарілий, тож у наступному виведенні будуть обидва імені.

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

## Читання й оновлення кешу {#work-with-cached-entries}

`getQueryData(key)` читає результат із кешу. `getQueryState(key)` додатково повертає стан запиту. Щоб одразу використати дані, викличте `fetchQuery({ key, fn })`. Щоб підготувати їх для наступного екрана, викличте `prefetchQuery({ key, fn })`.

Щоб змінити кілька записів одночасно, виберіть їх за префіксом ключа, предикатом або обома умовами. Для точного збігу ключа використовуйте `exact: true`.

```ts
import type { QueryClient } from '@xmob/queries';

async function refresh(client: QueryClient, accountId: string) {
  await client.invalidateQueries(['projects', accountId]);
  await client.refetchQueries(['profile', accountId], { exact: true });
  await client.cancelQueries(({ key }) => key[0] === 'search');
  client.removeQueries(['drafts'], { predicate: ({ key }) => key[1] === accountId });
}
```

`invalidateQueries` позначає всі відповідні записи як застарілі й оновлює активні запити. `refetchQueries` перезавантажує лише записи з активним і ввімкненим запитом. `clear()` очищає весь кеш.

## Які компоненти мають спільний кеш {#choose-the-cache-lifetime}

Коли компонент видаляють, запити й мутації його моделі звільняються. Інші компоненти можуть далі користуватися кешем. Хто його поділяє, визначає інжектор, що надає `QUERY_CLIENT`. Для окремого кешу [модуля](modules.md) чи тесту зареєструйте токен у дочірньому інжекторі.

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

Спільна копія `@xmob/queries` дає модулю змогу успадкувати клієнт основного застосунку. Якщо кожна збірка має власну копію, два токени `QUERY_CLIENT` є різними об’єктами. Передайте клієнт застосунку в модуль і зареєструйте його за токеном модуля через `{ provide: QUERY_CLIENT, useValue: hostClient }`.

Для [SSR](ssr.md) створюйте корінь на кожен запит. До рендерингу заповніть кеш сервера, а до гідратації — кеш браузера тими самими даними. Компоненти зможуть їх прочитати одразу. Автоматичні запити чекають монтування. Якщо ви надали клієнт через `useValue`, знищити його маєте ви.

Для власного кешу розширте `BaseQueryClient` або реалізуйте `QueryClient`. Метод `subscribe(options, listener)` має синхронно передати поточний стан, сповіщати слухача про зміни й повернути функцію скасування підписки.
