# Маршрутизация и навигация {#routing-and-navigation}

Если открыть `/users/42?tab=files&page=2` в новой вкладке, хочется сразу увидеть вторую страницу файлов пользователя 42. В `@xmob/routing` путь, фильтры и текущий маршрут доступны как наблюдаемые данные. Модель может начать загрузку ещё до монтирования компонента.

```sh
npm install @xmob/core @xmob/routing
```

Для работы с маршрутами и строками из URL достаточно этих пакетов. В первом примере мы ещё используем [Zod](https://zod.dev/), чтобы превратить `page` в число и проверить название вкладки. Для такой проверки установите Zod отдельно.

```sh
npm install 'zod@^4.1.1'
```

## Как открыть файлы пользователя {#declare-routes}

Создайте роутер для приложения и объявите маршруты, которые нужны при запуске. До рендеринга дождитесь `router.start()`. Роутер разберёт текущий URL, поэтому при переходе из закладок сразу откроется нужная страница. Повторный вызов `start()` вернёт тот же результат.

```ts
import { autorun } from '@xmob/core';
import { createRouter } from '@xmob/routing';
import { z } from 'zod';

const router = createRouter();
const home = router.route('/');
const users = router.route('/users');
const user = users.extend('/:id', {
  query: {
    tab: z.enum(['profile', 'files']).optional(),
    page: z.coerce.number().int().positive().catch(1),
  },
});
const pages = router.group({ home, users }, { index: home });

await router.start();
const stop = autorun(() => {
  if (router.isNotFound) console.log('Page not found');
  if (user.isOpened) console.log(user.params?.id, user.query.tab, user.query.page);
});

await user.open({ params: { id: 42 }, query: { tab: 'files', page: 2 } });
await user.update({ query: { page: 3 } });
// /users/42?tab=files&page=3

const url = user.createUrl({ params: { id: 15 } });
console.log(url, router.history.createHref(url));
await pages.open(); // Home
stop();
router.destroy();
```

- `open` добавляет запись в историю. В примере `update` меняет в этой записи только `page` на `3`. Идентификатор пользователя, вкладка `files`, фрагмент после `#` и состояние записи сохраняются. Для новой записи передайте `replace: false`. Чтобы убрать прежние фильтры, укажите `mergeQuery: false`.
- `createUrl` собирает URL без перехода. Для ссылки передайте его в `history.createHref(url)`. Такая ссылка сработает и при навигации через `#`. Если адрес уже известен, вызовите `router.navigate({ url, query, hash, state, replace })`.
- У роутера и у истории есть `back()`, `forward()` и `go(delta)`. Дождитесь результата. Если переход состоялся, вы получите `true`. Если его запретили, отменили или заменили новым переходом, вернётся `false`. При ошибке промис отклонится.
- Группа открыта, пока открыт хотя бы один её маршрут или его потомок. В примере `pages.open()` ведёт на главную, поскольку мы указали `home` в качестве индекса. Без явного индекса роутер ищет участника с `index: true`, затем первую доступную подгруппу. Если открывать нечего, `canNavigate` равен `false`.

## Как роутер сопоставляет URL с маршрутами {#matching-and-nested-paths}

Роутер открывает все маршруты, которые совпали с путём целиком, и их родителей. Для адреса `/users/new` в `router.matches` могут попасть сразу `/users/new` и `/users/:id`. Одного совпадения начала пути мало. С маршрутами из первого примера адрес `/users/42/unknown` даст 404. При этом виртуальный маршрут может остаться открытым.

Для выбора страницы проверяйте `isOpened`. Чтобы подсветить раздел меню по началу пути, используйте `isPathMatched`. В `path` хранится совпавший путь, а в `params` — декодированные параметры. У неактивного пути параметры равны `null`. Посмотреть связи в дереве можно через `parent`, `children` и `hasOpenedChildren`.

Метод `matchPath(path?)` проверяет точное совпадение без перехода. В следующем примере мы также задаём заголовок через `meta` и преобразуем идентификатор в число.

```ts
import { createRouter } from '@xmob/routing';

const router = createRouter({ baseUrl: '/app' });
const project = router.route('/projects/:id', {
  params: ({ id }) => /^\d+$/.test(id) && { projectId: Number(id) },
  meta: { title: 'Project' },
});
const files = project.extend('/files{/*path}');

console.log(project.matchPath('/app/projects/7')?.params.projectId); // 7
console.log(files.createUrl({ params: { id: 7, path: ['src', 'index.ts'] } }));
// /app/projects/7/files/src/index.ts
```

Для шаблонов пути используется синтаксис [path-to-regexp v8](https://github.com/pillarjs/path-to-regexp). TypeScript выводит типы параметров из шаблона.

- `:id` обозначает обязательную часть пути, а `{/:tab}` — необязательную.
- `*path` собирает несколько частей пути в массив, например `['src', 'index.ts']`.
- Необязательные группы можно вкладывать друг в друга, как в `/calendar{/:year{/:month}}`, или использовать для суффикса, как в `/files/:name{.:ext}`.

Дочерний маршрут наследует параметры пути и схему строки запроса родителя. Из пути приходят строки или массивы строк. Функция `params` может их преобразовать или отклонить совпадение, вернув `false` или `null`.

Маршруты можно добавлять и после запуска. Когда дерево изменится, дождитесь `router.ready`, чтобы роутер успел повторно проверить текущий URL. Удалить ветку можно через `route.destroy()`. Другой вариант — передать `signal` при объявлении маршрута и позже отправить сигнал отмены.

## Проверка доступа перед переходом {#guard-a-transition}

```ts
import { createRouter } from '@xmob/routing';

const router = createRouter();
router.route('/login');
const account = router.route('/account', {
  async beforeOpen({ signal }) {
    const response = await fetch('/api/session', { signal });
    if (response.status === 401) return { url: '/login', replace: true };
    if (!response.ok) throw new Error(response.statusText);
  },
  afterOpen({ signal }) {
    const source = new EventSource('/api/activity');
    signal.addEventListener('abort', () => source.close(), { once: true });
  },
});

await router.start();
console.log(account.isOpening, account.isOpened, account.isClosing);
```

Перед открытием `/account` роутер проверяет сессию. При ответе `401` пользователь попадёт на `/login`. По умолчанию перенаправление заменяет текущую запись в истории. Если перенаправления зациклятся, промис перехода завершится ошибкой.

Сначала роутер вызывает `beforeClose` от дочерних маршрутов к родителям. Затем для открываемых и обновляемых маршрутов вызывает `beforeOpen` от родителей к потомкам. При равных условиях важен порядок регистрации. Любая из этих проверок может отменить весь переход, вернув `false`.

В функцию проверки приходят адрес назначения и `AbortSignal`. Если пользователь уже начал другой переход, его выбор имеет приоритет, даже когда проверка игнорирует отмену. Кнопки «Назад» и «Вперёд» могут изменить адрес ещё до завершения проверки. При отказе роутер восстановит предыдущую запись.

URL и состояние маршрута обновляются одновременно. `afterOpen` получает новый сигнал, который сохраняется при вызовах `afterUpdate`. При выходе роутер отправляет сигнал отмены, выполняет функцию очистки из `afterOpen` и вызывает `afterClose`. В нашем примере сигнал закрывает поток событий. Ошибки на этом этапе передаются вызывающему коду, а состоявшийся переход остаётся в силе.

Управлять одним маршрутом независимо от остальных можно через реактивное условие `checkOpened`.

## Фильтры в URL {#work-with-query-parameters}

Исходные параметры доступны в `router.query`. Если нужны только фильтры, достаточно передать историю в `createQueryParams`. В примере добавим два значения `tag` и сменим страницу, сохранив фрагмент `#items`.

```ts
import { createMemoryHistory, createQueryParams } from '@xmob/routing';

const history = createMemoryHistory({ initialEntries: ['/catalog?page=2#items'] });
const query = createQueryParams({ history });
const tag = query.param('tag');

await tag.set(['books', 'music']);
console.log(tag.value); // ['books', 'music']
await query.update({ page: 3 });
console.log(history.locationUrl); // /catalog?page=3&tag=books&tag=music#items
await query.delete(['tag']);
history.destroy();
```

- `query.set` заменяет строку запроса целиком, `query.update` обновляет отдельные поля, а `query.delete` удаляет их. По умолчанию все три метода добавляют запись в историю. Вызов `set` у одного поля заменяет текущую запись. Выбор можно изменить через `{ replace }`.
- Для ссылки используйте `query.createUrl(patch, path?)` или `field.createUrl(value)`. При изменении параметров роутер сохраняет фрагмент и выполняет проверки перехода.
- Одно значение читается как строка, повторяющийся ключ даёт массив строк, а отсутствующий — `undefined`. Чтобы убрать ключ, запишите `null`, `undefined` или `[]`. Функции `parseSearchString` и `buildSearchString` используют `URLSearchParams`.

### Проверка и преобразование фильтров с Zod {#validate-query-parameters-with-zod}

В URL записано `page=2`. Исходное значение — строка `"2"`, а после обработки схемой Zod получится число `2`. В `query` можно передать набор схем для отдельных полей, как в первом примере. Если поля нужно проверить вместе, например сравнить две даты, передайте объект Zod. TypeScript выведет типы для состояния маршрута, проверок перехода и записи. Схему поля можно повторно использовать в `query.param`.

```ts
import { createMemoryHistory, createRouter } from '@xmob/routing';
import { z } from 'zod';

const history = createMemoryHistory({ initialEntries: ['/catalog?page=2&tag=books'] });
const router = createRouter({ history });
const pageNumber = z.coerce.number().int().positive().catch(1);
const catalog = router.route('/catalog', {
  query: z
    .object({
      page: pageNumber,
      tag: z.array(z.string()).default([]),
      archived: z.stringbool().default(false),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    })
    .refine(({ from, to }) => !from || !to || from <= to),
});

await router.start();
const page = router.query.param('page', pageNumber);
console.log(page.value, page.rawValue); // 2, "2"
console.log(catalog.query.tag); // ['books']
await page.set(3);
await catalog.update({ query: { archived: true } });
// /catalog?page=3&tag=books&archived=true

router.destroy();
history.destroy();
```

- Для одиночного поля берётся первое значение. `z.coerce.number()` преобразует строку в число, а `z.stringbool()` распознаёт флаги вроде `false` и `0`. Поле-массив получит все значения. Даже один `tag=books` превратится в `['books']`.
- Если ключа нет, схема получит `undefined`. Разрешите отсутствие ключа через `.optional()`, задайте значение по умолчанию через `.default(value)` или замените некорректное значение через `.catch(value)`. Необработанная ошибка прервёт переход ещё до вызова проверок и записи в историю. Отдельное поле проходит проверку при чтении `.value`.
- Каждый совпавший маршрут применяет свою синхронную схему. Дочерние маршруты наследуют обработанные поля и могут их переопределить. У объекта Zod работают дополнительные проверки и заданные правила для неизвестных ключей.
- Для записи в URL роутер вызывает `.encode()` у схемы поля и передаёт ей обработанное значение. Даты записываются в формате ISO. Для своего формата, например JSON, задайте `decode` и `encode` в [`z.codec()`](https://zod.dev/codecs). Односторонний `.transform()` справится с чтением, но при записи выдаст ошибку.

## Виртуальные маршруты для диалоговых окон {#virtual-routes}

Чтобы закрывать диалог кнопкой «Назад», для него не обязательно выделять отдельный путь. Здесь окно `filters` открывается при `?dialog=filters`, а `preview` просто хранит идентификатор в памяти. Обработчики `open` и `close` выполняются при явном вызове. Если URL изменился в браузере, диалог отреагирует без повторной записи в историю.

В `checkOpened` читайте `route.query` из аргумента функции. Там уже лежат параметры предполагаемого перехода. Если правки ещё не сохранены, `beforeClose` сможет отменить переход назад. Тогда и окно, и адрес останутся прежними. В остальном коде `router.query` по-прежнему показывает текущие параметры. Выполняйте проверку синхронно и не меняйте в ней состояние.

```ts
import { createRouter } from '@xmob/routing';

const router = createRouter();
let hasUnsavedFilters = false;
const filters = router.virtual({
  checkOpened: (route) => route.query.dialog === 'filters',
  beforeClose: () => !hasUnsavedFilters,
  open: () => router.query.update({ dialog: 'filters' }),
  close: () => router.query.delete(['dialog']),
});
const preview = router.virtual<{ id: number }>();

await router.start();
await filters.open();
hasUnsavedFilters = true;
await router.back(); // false, the dialog stays open
hasUnsavedFilters = false;
await router.back(); // true
await preview.open({ params: { id: 42 } });
await preview.close();
router.destroy();
```

## История переходов и несохранённые изменения {#choose-and-block-a-history}

По умолчанию в браузере роутер использует обычные пути, а на сервере хранит историю в памяти. Для адресов вида `#/settings` подойдёт `createHashHistory()`. Для работы внутри iframe передайте его `window` при создании любого из двух вариантов браузерной истории. Для истории в памяти можно задать список адресов `initialEntries` и начальную позицию `initialIndex`.

```ts
import { observable } from '@xmob/core';
import { blockHistoryWhile, createBrowserHistory, createRouter } from '@xmob/routing';

const history = createBrowserHistory();
const router = createRouter({ history });
const dirty = observable.box(false);
const stop = blockHistoryWhile(dirty.get, {
  history,
  blocker(tx) {
    if (window.confirm('Discard your edits?')) {
      dirty.set(false);
      void tx.retry().catch(console.error);
    }
  },
});

await router.start();
dirty.set(true);
await router.navigate({ url: '/settings' });
stop();
router.destroy();
history.destroy();
```

Пока `dirty` равен `true`, при попытке уйти со страницы появится запрос подтверждения. Перед `retry()` снимите блокировку, иначе проверка сработает снова. Активная блокировка также включает стандартное предупреждение браузера при закрытии вкладки.

Метод `history.block` перехватывает переходы и возвращает функцию снятия блокировки. В `blockHistoryWhile` для этого можно передать `AbortSignal`. Показать состояние блокировки в интерфейсе помогут `isBlocked`, `blockersCount` и `lastBlockedTx`. Для журнала завершённых переходов подпишитесь через `history.listen`. В обработчик придут `action` и `location`.

Если роутер создал историю сам, он её и уничтожит. Если передали её вы, вызовите `history.destroy()` самостоятельно. К одной истории подключайте только один работающий роутер. Меняйте адрес через API истории, чтобы кнопки «Назад» и «Вперёд» вели к нужным записям.

## Свой роутер для каждого серверного запроса {#request-scoped-routing-and-di}

По токену `ROUTER` модели с общим корнем получают один роутер. На сервере для каждого запроса регистрируйте фабрику в отдельном [инжекторе](di.md) и задавайте адрес запроса первым в истории. Инжектор освободит роутер. Историю мы создали сами, поэтому освободим её отдельно.

```ts
import { createInjector } from '@xmob/core';
import { ROUTER, createMemoryHistory, createRouter } from '@xmob/routing';

export async function resolvePage(url: string) {
  const root = createInjector([
    {
      provide: ROUTER,
      useFactory: () =>
        createRouter({ history: createMemoryHistory({ initialEntries: [url] }) }),
    },
  ]);
  const router = root.get(ROUTER);
  const project = router.route('/projects/:id');
  try {
    await router.start();
    return { projectId: project.params?.id, notFound: router.isNotFound };
  } finally {
    root.destroy();
    router.history.destroy();
  }
}
```

При [серверном рендеринге](ssr.md) дождитесь конца рендеринга и только потом уничтожайте корень. В браузере объявите те же маршруты до гидратации.

## Загрузка проекта или панели при переходе {#load-data-or-connect-a-module}

[Запрос](queries.md) ниже читает идентификатор открытого проекта. При смене проекта изменится ключ запроса. При уходе со страницы функция вернёт `null` и подписка прекратится. За отмену запроса и кеш отвечает клиент.

```ts
import { createRouter } from '@xmob/routing';
import { createQueryClient, query } from '@xmob/queries';

const router = createRouter();
const client = createQueryClient();
const project = router.route('/projects/:id');
const details = query(() => {
  const id = project.params?.id;
  if (!project.isOpened || !id) return null;
  return {
    client,
    key: ['project', id],
    fn: async ({ signal }) => {
      const response = await fetch('/api/projects/' + encodeURIComponent(id), { signal });
      if (!response.ok) throw new Error(response.statusText);
      return response.json();
    },
  };
});

await router.start();
export function shutdown() {
  details.destroy();
  client.destroy();
  router.destroy();
}
```

Чтобы подключить [модуль](modules.md#load-a-feature-on-demand) при входе на страницу, вызовите `connect` в `afterOpen` и верните `connection.disconnect`. Если пользователь уйдёт до окончания загрузки, панель уже не появится.

```ts
import { createModule, type ModuleLoader } from '@xmob/core/modules';
import { createRouter } from '@xmob/routing';

export function createWorkspace(load: ModuleLoader) {
  const modules = createModule();
  const router = createRouter();
  router.route('/review', {
    afterOpen() {
      const connection = modules.connect('review', load);
      void connection.ready.catch(console.error);
      return connection.disconnect;
    },
  });
  return {
    start: () => router.start(),
    destroy() {
      router.destroy();
      modules.destroy();
    },
  };
}
```
