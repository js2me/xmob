# Маршрутизация и навигация {#routing-and-navigation}

В `@xmob/routing` текущий маршрут, путь и параметры строки запроса — наблюдаемые данные. При переходе в другой проект можно [загрузить его данные](#load-data-or-connect-a-module) ещё до монтирования компонента.

```sh
npm install @xmob/core @xmob/routing
```

Если нужно проверять или преобразовывать параметры URL, установите [Zod](https://zod.dev/). Для чтения строк из URL и переходов между страницами Zod не требуется.

```sh
npm install 'zod@^4.1.1'
```

## Объявление маршрутов и передача параметров {#declare-routes}

Создайте роутер и объявите маршруты, которые нужны при запуске. До первого рендеринга дождитесь `router.start()`, чтобы открыть страницу по текущему URL. Повторный вызов `start()` не запускает роутер заново.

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
await pages.open(); // Откроется главная страница.
stop();
router.destroy();
```

Вызов `user.open` открывает вторую страницу списка файлов пользователя `42`. Затем `user.update` меняет только номер страницы. В адресе `/users/42?tab=files&page=3` сохраняются идентификатор пользователя и выбранная вкладка.

- По умолчанию `open` добавляет запись в историю, а `update` заменяет текущую. Метод `update` сохраняет остальные параметры пути и строки запроса, фрагмент и состояние. Чтобы добавить запись, передайте `replace: false`. Чтобы сбросить прежние параметры запроса, укажите `mergeQuery: false`.
- Метод `createUrl` собирает URL без перехода. Чтобы ссылка работала и при навигации через `#`, передайте URL в `router.history.createHref(url)`. Если адрес уже известен, вызовите `router.navigate({ url, query, hash, state, replace })`.
- У роутера и истории есть методы `back()`, `forward()` и `go(delta)`. При успешном переходе `await` вернёт `true`. Если переход запретили, отменили или заменили новым, вы получите `false`. При ошибке `await` выбросит исключение.
- Группа открыта, пока открыт хотя бы один её маршрут или его потомок. В примере `pages.open()` открывает указанный в `index` маршрут `home`. Без `index` роутер ищет маршрут с `index: true`, затем первую доступную подгруппу. Если подходящего маршрута нет, `canNavigate` равен `false`.

## Как роутер сопоставляет URL с маршрутами {#matching-and-nested-paths}

Роутер открывает все маршруты, которые совпали с путём целиком, и их родителей. Например, для адреса `/users/new` в `router.matches` могут попасть сразу `/users/new` и `/users/:id`.

В первом примере для `/users/42/unknown` нет маршрута. Свойство `router.isNotFound` станет равным `true`, и приложение сможет показать страницу 404. При этом [виртуальный маршрут](#virtual-routes) может остаться открытым.

При выборе страницы проверяйте `isOpened`. Чтобы подсветить раздел меню по началу пути, используйте `isPathMatched`. В `path` хранится совпавшая часть пути, в `params` — декодированные параметры. Если путь не совпал, оба свойства равны `null`. Просмотреть дерево маршрутов можно через `parent`, `children` и `hasOpenedChildren`.

Метод `matchPath(path?)` проверяет точное совпадение без перехода. В примере `baseUrl` задаёт общий префикс `/app`, а функция `params` преобразует строковый `id` в число `projectId`.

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

Задавайте шаблоны пути в синтаксисе [path-to-regexp v8](https://github.com/pillarjs/path-to-regexp). TypeScript выводит типы параметров из шаблона.

- `:id` обозначает обязательную часть пути, а `{/:tab}` — необязательную.
- `*path` собирает несколько частей пути в массив, например `['src', 'index.ts']`.
- Необязательные группы можно вкладывать друг в друга, как в `/calendar{/:year{/:month}}`, или использовать для суффикса, как в `/files/:name{.:ext}`.

Дочерний маршрут наследует параметры пути и схему строки запроса родителя. Функция `params` может преобразовать строки или массивы строк из URL либо отклонить совпадение, вернув `false` или `null`. В примере `project` не откроется для `/app/projects/new`, поскольку `new` не состоит из цифр.

Маршруты можно добавлять и после запуска. Чтобы удалить маршрут вместе с дочерними маршрутами, вызовите `route.destroy()`. Если при объявлении маршрута вы передали `signal`, можно также отправить сигнал отмены. После добавления или удаления маршрутов выполните `await router.ready`, чтобы дождаться повторной проверки текущего URL.

## Проверка доступа перед переходом {#guard-a-transition}

Перед открытием `/account` роутер проверяет сеанс в `beforeOpen`. Если сервер вернёт `401`, роутер перенаправит пользователя на `/login`. При успешной проверке `afterOpen` откроет соединение с `/api/activity`.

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

По умолчанию при перенаправлении роутер заменяет текущую запись в истории. Если перенаправления зациклятся, переход завершится ошибкой.

Перед переходом роутер выполняет проверки в два этапа.

1. Для маршрутов, которые закроются, вызывает `beforeClose` сначала у дочерних маршрутов, затем у родительских.
2. Для маршрутов, которые откроются или обновятся, вызывает `beforeOpen` сначала у родителей, затем у потомков.

Маршруты одного уровня роутер проверяет в порядке регистрации. Если хотя бы одна проверка вернёт `false`, роутер отменит весь переход.

Проверка получает адрес назначения и `AbortSignal`. Новый переход отменяет предыдущий, даже если проверка игнорирует сигнал. При нажатии «Назад» или «Вперёд» браузер может изменить URL до завершения проверок. Если проверка запретит переход, роутер восстановит предыдущую запись.

Роутер одновременно обновляет URL и состояние маршрутов. Обработчик `afterOpen` получает новый сигнал, который сохраняется при вызовах `afterUpdate`. Когда маршрут закрывается, роутер отправляет сигнал отмены. В примере обработчик `abort` вызывает `source.close()`.

Затем роутер выполняет функцию очистки из `afterOpen` и вызывает `afterClose`. Если обработчик выбросит исключение, вызывающий код получит ошибку, но переход уже состоялся.

С помощью `checkOpened` можно задать дополнительное условие для открытия маршрута. Если путь совпал, но `checkOpened` вернул `false`, параметры пути останутся доступны в `params`, а `isOpened` будет равен `false`.

## Параметры строки запроса {#work-with-query-parameters}

Прочитать исходные значения параметров можно в `router.query.data`. Чтобы работать с параметрами без роутера, передайте историю в `createQueryParams`.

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

Вызов `tag.set` добавляет к адресу два значения `tag`, а `query.update` меняет номер страницы. Фрагмент `#items` сохраняется.

- `query.set` заменяет строку запроса целиком, `query.update` обновляет отдельные поля, а `query.delete` удаляет их. По умолчанию все три метода добавляют запись в историю. Вызов `tag.set` заменяет текущую запись. Параметр `replace` меняет это поведение.
- Чтобы получить ссылку без перехода, вызовите `query.createUrl(patch, path?)` или `field.createUrl(value)`. При изменении параметров через роутер действуют обычные проверки перехода.
- Для одного значения вы получите строку, для повторяющегося ключа — массив строк, для отсутствующего — `undefined`. Чтобы убрать ключ, передайте `null`, `undefined` или `[]`. Функции `parseSearchString` и `buildSearchString` используют `URLSearchParams`.

### Проверка и преобразование параметров с Zod {#validate-query-parameters-with-zod}

Для независимых параметров передайте в `query` набор схем Zod. Если нужно проверить несколько полей вместе, используйте `z.object`. В примере `.refine` проверяет, что дата начала не позже даты окончания.

TypeScript выводит типы для состояния маршрута, параметров проверки и значений, которые можно записать в URL. Схему одного поля можно передать и в `query.param`.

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

В `page.rawValue` хранится строка `'2'` из URL. В `page.value` после преобразования по схеме `pageNumber` хранится число `2`.

- Для одиночного поля роутер берёт первое значение. Метод `z.coerce.number()` преобразует строку в число, а `z.stringbool()` распознаёт флаги вроде `false` и `0`. Для массива роутер передаёт все значения. Даже один `tag=books` даёт `['books']`.
- Если ключа нет, схема получает `undefined`. Разрешите отсутствие ключа через `.optional()`, задайте значение по умолчанию через `.default(value)` или замените некорректное значение через `.catch(value)`. Ошибка схемы прервёт переход до вызова `beforeOpen` и изменения истории. Отдельное поле `query.param` проходит проверку при чтении `.value`.
- Каждый совпавший маршрут применяет свою синхронную схему. Дочерние маршруты наследуют обработанные поля и могут их переопределять. С `z.object` действуют дополнительные проверки и правила обработки неизвестных ключей.
- Перед записью значения в URL роутер вызывает `.encode()` у схемы поля. Даты он записывает в формате ISO. Для собственного формата, например JSON, задайте `decode` и `encode` в [`z.codec()`](https://zod.dev/codecs). Если использовать односторонний `.transform()`, чтение сработает, а запись завершится ошибкой.

## Виртуальные маршруты {#virtual-routes}

Виртуальный маршрут позволяет открыть диалог без отдельного пути. В примере `filters` зависит от параметра URL `dialog=filters`, а `preview` управляется через `open()` и `close()`.

Во время перехода `route.query` в `checkOpened` содержит параметры адреса назначения. Свойство `router.query.data` по-прежнему отражает текущий URL. Функция `checkOpened` должна работать синхронно и без побочных эффектов. Чтобы запретить закрытие диалога, верните `false` из `beforeClose`.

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
await router.back(); // false, диалог остаётся открытым
hasUnsavedFilters = false;
await router.back(); // true
await preview.open({ params: { id: 42 } });
await preview.close();
router.destroy();
```

Пока `hasUnsavedFilters` равен `true`, `router.back()` возвращает `false` и диалог остаётся открытым. После сохранения фильтров переход назад закрывает диалог. При переходе через историю браузера роутер не добавляет запись и не вызывает обработчики `open` и `close`. Они работают только при явном вызове одноимённых методов.

## История переходов и несохранённые изменения {#choose-and-block-a-history}

В браузере роутер по умолчанию использует обычные пути. Для адресов вида `#/settings` подойдёт `createHashHistory()`. Для работы в `iframe` передайте его `window` при создании браузерной истории любого из двух типов. На сервере роутер хранит историю в памяти. Можно задать список адресов `initialEntries` и начальную позицию `initialIndex`.

Чтобы предупредить пользователя о несохранённых изменениях при переходе на другую страницу, вызовите `blockHistoryWhile`.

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

Пока `dirty.get()` возвращает `true`, при попытке открыть `/settings` срабатывает `blocker`. Если пользователь согласен отменить правки, `dirty.set(false)` снимает блокировку, а `tx.retry()` повторяет переход. Снимите блокировку до `retry()`, иначе проверка сработает снова.

При активной блокировке браузер также может показать стандартное предупреждение при закрытии вкладки.

Метод `history.block` перехватывает переходы и возвращает функцию снятия блокировки. Чтобы остановить `blockHistoryWhile`, вызовите `stop()` или передайте `AbortSignal` и позже отправьте сигнал отмены.

Проверить состояние блокировки можно через `isBlocked`, `blockersCount` и `lastBlockedTx`. Для журнала переходов подпишитесь через `history.listen`. Обработчик получит объект с полями `action` и `location`.

При вызове `router.destroy()` роутер освобождает историю, которую создал сам. Если вы передали `history` при создании роутера, вызовите `history.destroy()` самостоятельно. Подключайте к истории только один активный роутер. Меняйте адрес через API истории, чтобы кнопки «Назад» и «Вперёд» вели к нужным записям.

## Свой роутер для каждого серверного запроса {#request-scoped-routing-and-di}

Модели с общим корневым инжектором получают по токену `ROUTER` один роутер. Для каждого серверного запроса создавайте отдельный [инжектор](di.md) и начинайте историю с URL запроса.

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

Для адреса `/projects/42` функция `resolvePage` вернёт `{ projectId: '42', notFound: false }`. Вызов `root.destroy()` освобождает роутер. Историю, переданную через `history`, нужно освободить отдельно.

При [серверном рендеринге](ssr.md) закрывайте корневой инжектор только после завершения рендеринга. В браузере объявите те же маршруты до гидратации.

## Загрузка данных или модуля при открытии маршрута {#load-data-or-connect-a-module}

Включите `project.params?.id` в [ключ запроса](queries.md), чтобы у каждого проекта была своя запись в кеше. При смене проекта `query` начнёт загружать его данные. Когда маршрут закроется, функция настроек вернёт `null` и xmob отпишется от записи.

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

Чтобы [подключить модуль](modules.md#load-a-feature-on-demand), вызовите `modules.connect` в `afterOpen`. Верните `connection.disconnect`, и роутер отключит модуль при закрытии маршрута. Если маршрут закроется до окончания загрузки, xmob не вызовет `mount`.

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
