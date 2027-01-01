# Запити й мутації {#queries-and-mutations}

У `@xmob/queries` запити з однаковим ключем і спільним `QueryClient` використовують один запис кешу. Якщо завантаження вже триває, підписники дочекаються тієї ж відповіді. Кожен клієнт має власний кеш.

```sh
npm install @xmob/core @xmob/queries
```

## Запити й мутації в моделі компонента {#load-a-project}

У прикладі `ProjectCard` завантажує проєкт за `props.id`. Коли ви натискаєте **Archive**, мутація надсилає `PATCH`, оновлює картку проєкту за відповіддю сервера й запитує свіжі дані для відкритих списків проєктів.

У [моделі компонента](models.md) `query` і `mutation` використовують найближчий клієнт. За замовчуванням його надає кореневий інжектор. Щоб різні дерева компонентів працювали зі спільним кешем, укажіть один [батьківський інжектор](models.md#component-options). Для відстеження читань у JSX підключіть [плагін Vite](vite.md).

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

В `onSuccess` формуйте ключ `['project', id]` з `id`, переданого в `mutate`. На момент відповіді користувач може відкрити інший проєкт, і тоді `props.id` указуватиме на нього.

Ключ запиту — масив значень, сумісних із JSON. Додайте до нього всі параметри, від яких залежить результат. Порядок полів об’єкта неважливий. Не додавайте до ключа паролі й токени доступу.

## Завантаження й оновлення даних {#control-loading}

- Для сталого ключа передавайте параметри об’єктом, а якщо ключ залежить від пропсів — функцією. Поки бракує вхідних даних, повертайте `null`. Якщо ключ уже відомий, призупиніть завантаження за допомогою `enabled: false`.
- Передайте `signal` у `fetch`. Клієнт зможе скасувати запит, коли відпишеться останній підписник. Навіть якщо відповідь на скасований запит надійде пізніше, вона не перезапише нові дані.
- Параметр `staleTime` визначає термін актуальності даних у мілісекундах. У прикладі це 30 секунд, за замовчуванням — `0`. Параметр `gcTime` задає термін зберігання запису без підписників, за замовчуванням `300_000` мс (п’ять хвилин).
- Доки `isLoading` дорівнює `true`, показуйте індикатор першого завантаження. Щоб відображати його й під час фонового оновлення, використовуйте `isFetching`. Метод `refetch()` запитує нові дані, а `invalidate()` позначає поточний запис як застарілий.
- Замініть дані в кеші через `setData(next)` або `setData(previous => next)`. Незбережені зміни тримайте у [спостережуваних полях](stores.md).

**Що буде, якщо два збереження відбуваються одночасно?** Кожен виклик `mutate(variables)` має свій проміс і власні обробники `onSuccess`, `onError` та `onSettled`. Обробляйте відхилення промісу, навіть якщо інтерфейс показує `error`.

Поля `data` й `error` стосуються останнього виклику. Прапорець `isPending` залишається рівним `true`, доки не завершаться всі виклики. Щоб прибрати результат з екрана, викличте `reset()`.

Під час виклику `destroy()` мутація надсилає сигнал скасування. На цей момент сервер уже міг зберегти зміни.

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

Перша сторінка починається з позиції `0`. Для наступної сторінки `getNextPageParam` додає до поточної позиції кількість отриманих рядків. Якщо сторінка порожня, функція повертає `null`.

Кожна сторінка `data.pages[i]` має свій курсор `data.pageParams[i]`. Коли сторінки закінчаться, поверніть із функції обчислення курсора `null` або `undefined`. Щоб повернутися назад, перевірте `hasPreviousPage` й викличте `fetchPreviousPage()`. Кожен напрямок має свої прапорці завантаження й помилок, наприклад `isFetchingNextPage` і `isFetchNextPageError`.

З `maxPages: 3` завантаження четвертої сторінки вилучить першу. Якщо знову завантажити першу, зникне четверта. Щоб зберегти всі сторінки, пропустіть `maxPages` або задайте нуль.

Оновлення починається з першого збереженого курсора й далі йде за новими курсорами. Старі сторінки видно до успішного завершення всього оновлення. Одночасні завантаження за одним ключем використовують спільний запит.

Якщо сервер має специфікацію OpenAPI, можна [згенерувати клієнт](queries-api.md) і викликати `.toInfiniteQuery()` для кінцевої точки.

## Запити без інжектора {#use-an-explicit-client}

Передайте один `client` у `query` і `mutation`. Явно вказаний клієнт має пріоритет і в моделі. У прикладі `add.mutate('Lin')` додає ім’я до локального масиву, а `invalidateQueries` оновлює `users.data` без звернення до сервера.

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

У прикладі `refresh` виконує чотири операції.

- `invalidateQueries` позначає дані проєктів як застарілі й оновлює їх для активних підписників.
- `refetchQueries` оновлює лише профіль із зазначеним ключем, якщо є активні підписники з увімкненим завантаженням.
- `cancelQueries` скасовує всі поточні пошукові запити.
- `removeQueries` видаляє з кешу чернетки вибраного облікового запису.

Щоб очистити весь кеш, викличте `clear()`.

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

Виклик `panel.destroy()` звільняє клієнт панелі разом із кешем. Якщо застосунок і модуль використовують одну копію `@xmob/queries`, за замовчуванням модуль успадковує клієнт застосунку.

Якщо застосунок і модуль зібрано з різними копіями пакета, їхні токени `QUERY_CLIENT` теж різні. Передайте клієнт застосунку в модуль і зареєструйте його з токеном модуля через `{ provide: QUERY_CLIENT, useValue: hostClient }`.

Для [SSR](ssr.md) створюйте окремий кореневий інжектор для кожного запиту. Заповніть кеш на сервері перед рендерингом, а в браузері — тими самими даними перед гідратацією. Компонент одразу прочитає дані. Автоматичні запити почнуться під час монтування.

Якщо ви передали клієнт через `useValue`, наприкінці роботи викличте `client.destroy()` самостійно.

Для власного кешу розширте `BaseQueryClient` або реалізуйте `QueryClient`. Метод `subscribe(options, listener)` має синхронно передати поточний стан, сповіщати слухача про зміни й повернути функцію скасування підписки.
