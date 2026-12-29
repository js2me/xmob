# Маршрутизація й навігація {#routing-and-navigation}

В `@xmob/routing` поточний маршрут, шлях і параметри рядка запиту доступні як спостережувані дані. Модель може реагувати на переходи ще до монтування компонента.

```sh
npm install @xmob/core @xmob/routing
```

Якщо потрібно перевіряти чи перетворювати параметри URL, установіть [Zod](https://zod.dev/) окремо. Маршрути й читання рядків з URL працюють без нього.

```sh
npm install 'zod@^4.1.1'
```

## Оголошення маршрутів і передавання параметрів {#declare-routes}

Створіть роутер застосунку й оголосіть потрібні на старті маршрути. До рендерингу виконайте `await router.start()`. Роутер перевірить URL в адресному рядку, тож посилання із закладки спрацює вже під час першого рендерингу. Повторний виклик `start()` поверне той самий результат запуску.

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

- `open` додає запис до історії. `update` замінює поточний запис, зберігаючи решту параметрів шляху й рядка запиту, фрагмент і стан. Щоб зберегти попередній запис, передайте `replace: false`. Щоб скинути попередні параметри запиту, вкажіть `mergeQuery: false`.
- `createUrl` створює URL без переходу. Передайте результат у `history.createHref(url)`, щоб отримати посилання, яке працює і з історією на основі хешу. Для переходу за готовим URL використайте `router.navigate({ url, query, hash, state, replace })`.
- `back()`, `forward()` та `go(delta)` працюють і на роутері, і на його історії. Дочекайтеся результату. Ви отримаєте `true`, коли перехід відбудеться, або `false`, якщо його відхилено, скасовано чи замінено іншим. Помилка відхилить проміс.
- Група залишається відкритою, поки відкритий хоча б один її маршрут або нащадок. Без явного індексу роутер шукає `index: true`, а потім першу підгрупу, яку може відкрити. Якщо цілі немає, `canNavigate` має значення `false`.

## Як URL зіставляється з вкладеними маршрутами {#matching-and-nested-paths}

Роутер відкриває всі маршрути, що збігаються з повним шляхом, та їхніх батьків. Для `/users/new` у `router.matches` можуть бути і `/users/new`, і `/users/:id`. Самого збігу префікса замало. Якщо є лише маршрути вище, `/users/42/unknown` дасть 404. Віртуальний маршрут може залишатися відкритим і на цій сторінці.

Вибирайте сторінку за `isOpened`, а відповідний розділ меню підсвічуйте за `isPathMatched`. Шлях і декодовані параметри доступні в `path` та `params`, положення в дереві — у `parent`, `children` і `hasOpenedChildren`. Для неактивного шляху параметри дорівнюють `null`.

Щоб перевірити точний збіг без переходу, використайте `matchPath(path?)`.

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

Шляхи використовують синтаксис [path-to-regexp v8](https://github.com/pillarjs/path-to-regexp). TypeScript виводить параметри із шаблону.

- `:id` — обов’язковий сегмент. З `{/:tab}` вкладку можна пропустити.
- `*path` охоплює кілька сегментів, наприклад `['src', 'index.ts']`.
- Необов’язкові групи можна вкладати одну в одну, як у `/calendar{/:year{/:month}}`, або охопити ними суфікс, як у `/files/:name{.:ext}`.

Дочірній маршрут успадковує параметри шляху й схему запиту батьківського. Початкові значення шляху — рядки або масиви рядків. Функція `params` може їх перетворити або відхилити збіг, повернувши `false` чи `null`.

Маршрути можна додавати й після запуску. Змінивши дерево, виконайте `await router.ready`, щоб дочекатися повторної перевірки поточного URL. Щоб видалити гілку, викличте `route.destroy()` або передайте `signal` під час оголошення маршруту й скасуйте його пізніше.

## Як перевірити доступ до відкриття сторінки {#guard-a-transition}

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

Типово перенаправлення замінює поточний запис історії. Цикл перенаправлень відхиляє проміс переходу.

Роутер викликає `beforeClose` від дочірніх маршрутів до батьківських, потім `beforeOpen` у зворотному напрямку для маршрутів, які відкриються чи оновляться. За однакових умов діє порядок реєстрації. Кожна перевірка може скасувати весь перехід, повернувши `false`.

Функція перевірки отримує адресу призначення й `AbortSignal`. Новий перехід має пріоритет, навіть якщо перевірка ігнорує скасування. Кнопки «Назад» і «Вперед» можуть змінити URL до завершення перевірки. У разі відмови роутер відновить попередній запис.

URL і стан маршруту оновлюються разом. `afterOpen` отримує новий сигнал, який залишається активним між викликами `afterUpdate`. На виході роутер активує сигнал скасування, виконує очищення з `afterOpen` і викликає `afterClose`. На цьому етапі помилки обробників передаються коду, що ініціював перехід, хоча сам перехід уже відбувся.

Щоб керувати лише одним маршрутом, передайте йому реактивний предикат `checkOpened`. Інші маршрути зі збігом залишаться відкритими.

## Параметри рядка запиту {#work-with-query-parameters}

Початкові параметри доступні в `router.query`. Щоб працювати з ними без роутера, передайте історію в `createQueryParams`.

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

- `query.set` замінює рядок запиту, `query.update` об’єднує поля, а `query.delete` видаляє їх. Типово всі три методи додають запис до історії. Метод `set` окремого поля замінює поточний запис. Поведінку можна вибрати через `{ replace }`.
- Створюйте посилання через `query.createUrl(patch, path?)` або `field.createUrl(value)`. Оновлення параметрів зберігає фрагмент і запускає перевірки переходу.
- Початкове значення — рядок, масив рядків для повторюваного ключа або `undefined` для відсутнього. Запишіть `null`, `undefined` чи `[]`, щоб його видалити. `parseSearchString` і `buildSearchString` використовують `URLSearchParams`.

### Перевірка та перетворення параметрів із Zod {#validate-query-parameters-with-zod}

Для незалежних параметрів передайте в `query` набір схем Zod. Якщо треба перевірити кілька полів разом, наприклад дати початку й завершення, передайте об’єкт Zod. TypeScript виведе типи для стану маршруту, перевірок переходу й запису. Схему поля можна використати й у `query.param`.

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

- Скалярне поле читає перше значення. `z.coerce.number()` перетворює числа, а `z.stringbool()` обробляє прапорці на кшталт `false` та `0`. Поле-масив отримує всі значення. Навіть `tag=books` стає `['books']`.
- Відсутні ключі надходять як `undefined`. Дозвольте їх через `.optional()`, задайте типове значення через `.default(value)` або заміну для хибних даних через `.catch(value)`. Необроблена помилка валідації відхиляє перехід ще до запуску перевірок і зміни історії. Окремі поля проходять валідацію під час читання `.value`.
- Кожен відповідний маршрут виконує власну синхронну схему. Дочірні маршрути успадковують розібрані поля й можуть їх перевизначити. Об’єкт Zod також застосовує додаткові перевірки та правила для невідомих ключів.
- Щоб записати поле назад в URL, роутер викликає `.encode()` з розібраним значенням. Дати стають рядками ISO. Для власного формату, наприклад JSON, визначте обидва напрямки в [`z.codec()`](https://zod.dev/codecs). Односторонній `.transform()` дозволяє прочитати URL, але під час запису викине виняток.

## Віртуальні маршрути {#virtual-routes}

Для віртуального маршруту не потрібен окремий шлях. Обробники `open` та `close` виконуються в разі явного виклику. Перехід через історію браузера змінює стан маршруту без додавання нового запису.

У `checkOpened` аргумент `route.query` містить параметри майбутнього переходу, а `router.query` досі відповідає поточному URL. Функція `checkOpened` має бути синхронною та без побічних ефектів. Заблокувати перехід можна в `beforeClose`.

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

## Історія й незбережені зміни {#choose-and-block-a-history}

За замовчуванням роутер використовує шляхи браузера на клієнті й історію в пам’яті на сервері. Для посилань на кшталт `#/settings` використайте `createHashHistory()`. Для iframe передайте його `window` одній із двох фабрик історії браузера. Щоб почати із середини списку записів у пам’яті, задайте `initialEntries` та `initialIndex`.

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

Зніміть блокування до виклику `retry()`, інакше воно спрацює знову. Активне блокування також вмикає стандартне попередження браузера під час закриття вкладки.

`history.block` перехоплює переходи й повертає функцію зняття блокування. `blockHistoryWhile` також приймає `AbortSignal` для очищення. Щоб показати стан блокування, читайте `isBlocked`, `blockersCount` або `lastBlockedTx`. Для журналу завершених переходів використайте `history.listen` і читайте `action` та `location`.

Роутер знищує історію, яку створив сам. Якщо ви передали її ззовні, знищте самостійно. Для однієї історії запускайте один роутер і змінюйте її через його API, щоб кнопки «Назад» і «Вперед» знаходили потрібні записи.

## Окремий роутер для кожного запиту до сервера {#request-scoped-routing-and-di}

За токеном `ROUTER` моделі зі спільним коренем отримують один роутер. Для кожного серверного запиту створюйте окремий [інжектор](di.md) і починайте історію з адреси запиту. Інжектор звільнить роутер. Якщо ви передали йому власну історію, звільніть її окремо.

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

Для [SSR](ssr.md) дочекайтеся завершення рендерингу, перш ніж знищити корінь. У браузері оголосіть ті самі маршрути до гідратації.

## Завантаження даних або модуля під час відкриття маршруту {#load-data-or-connect-a-module}

Додайте `params.id` до [ключа запиту](queries.md), щоб кожен `id` мав окремий запис у кеші. Коли маршрут закриється, поверніть `null` для відписки.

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

Під час підключення [модуля](modules.md#load-a-feature-on-demand) в `afterOpen` поверніть `connection.disconnect` для очищення. Якщо маршрут закриється до завершення завантаження, `mount` не запуститься.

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
