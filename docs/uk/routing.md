# Маршрутизація й навігація {#routing-and-navigation}

Відкрийте `/users/42?tab=files&page=2` у новій вкладці. Застосунок має показати другу сторінку файлів користувача 42. У `@xmob/routing` шлях, фільтри й поточний маршрут спостережувані, тому модель може завантажити потрібні дані ще до монтування компонента.

```sh
npm install @xmob/core @xmob/routing
```

Роутер може самостійно читати необроблені параметри URL. У першому прикладі ми ще використовуємо [Zod](https://zod.dev/), щоб перетворити `page` на число й перевірити назву вкладки. Якщо потрібна така перевірка, установіть Zod окремо.

```sh
npm install 'zod@^4.1.1'
```

## Як відкрити файли користувача {#declare-routes}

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

- `open` додає запис до історії. Тут `update` змінює лише `page` на `3`. Ідентифікатор користувача, вкладка `files`, фрагмент і стан історії зберігаються. Щоб залишити попередній запис, передайте `replace: false`. Щоб скинути старі фільтри, використайте `mergeQuery: false`.
- `createUrl` створює URL без переходу. Передайте результат у `history.createHref(url)`, щоб отримати посилання, яке працює і з історією на основі хешу. Для переходу за готовим URL використайте `router.navigate({ url, query, hash, state, replace })`.
- `back()`, `forward()` та `go(delta)` працюють і на роутері, і на його історії. Дочекайтеся результату. Ви отримаєте `true`, коли перехід відбудеться, або `false`, якщо його відхилено, скасовано чи замінено іншим. Помилка відхилить проміс.
- Група залишається відкритою, поки відкритий хоча б один її маршрут або нащадок. `pages.open()` веде на головну, бо індексом вибрано `home`. Без явного індексу роутер шукає `index: true`, а потім першу підгрупу, яку може відкрити. Якщо цілі немає, `canNavigate` має значення `false`.

## Як URL зіставляється з вкладеними маршрутами {#matching-and-nested-paths}

Роутер відкриває всі маршрути, що збігаються з повним шляхом, та їхніх батьків. Для `/users/new` у `router.matches` можуть бути і `/users/new`, і `/users/:id`. Самого збігу префікса замало. Якщо є лише маршрути вище, `/users/42/unknown` дасть 404. Віртуальний маршрут може залишатися відкритим і на цій сторінці.

Вибирайте сторінку за `isOpened`, а відповідний розділ меню підсвічуйте за `isPathMatched`. Шлях і декодовані параметри доступні в `path` та `params`, положення в дереві — у `parent`, `children` і `hasOpenedChildren`. Для неактивного шляху параметри дорівнюють `null`.

Щоб перевірити точний збіг без переходу, використайте `matchPath(path?)`. Приклад нижче також додає заголовок через `meta` і перетворює ідентифікатор на число.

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

Перш ніж відкрити `/account`, роутер перевіряє сеанс. Код `401` перенаправляє користувача на `/login`. Типово перенаправлення замінює поточний запис історії. Цикл перенаправлень відхиляє проміс переходу.

Роутер викликає `beforeClose` від дочірніх маршрутів до батьківських, потім `beforeOpen` у зворотному напрямку для маршрутів, які відкриються чи оновляться. За однакових умов діє порядок реєстрації. Кожна перевірка може скасувати весь перехід, повернувши `false`.

Перевірка отримує запропоновану адресу й `AbortSignal`. Якщо користувач почне інший перехід, той матиме пріоритет, навіть коли перевірка ігнорує скасування. Кнопки «Назад» і «Вперед» можуть змінити адресу під час перевірки. Якщо вона не пройде, роутер відновить попередній запис.

URL і стан маршруту оновлюються разом. `afterOpen` отримує новий сигнал, який залишається активним між викликами `afterUpdate`. На виході роутер активує сигнал скасування, виконує очищення з `afterOpen` і викликає `afterClose`. У прикладі сигнал закриває потік подій. На цьому етапі помилки обробників передаються коду, що ініціював перехід, хоча сам перехід уже відбувся.

Щоб керувати лише одним маршрутом, передайте йому реактивний предикат `checkOpened`. Інші маршрути зі збігом залишаться відкритими.

## Як зберігати фільтри в URL {#work-with-query-parameters}

`router.query` повертає необроблені параметри. Якщо потрібні лише фільтри, поєднайте `createQueryParams` з історією. У прикладі додаємо два значення `tag` й переходимо на іншу сторінку, зберігаючи фрагмент `#items`.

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

### Розбір і перевірка фільтрів за допомогою Zod {#validate-query-parameters-with-zod}

З URL із `page=2` спочатку надходить рядок `"2"`. Схема Zod дає число `2`. Передайте в `query` мапу схем полів, як вище, або об’єкт Zod, якщо треба перевірити кілька полів разом, наприклад дві дати. TypeScript виведе типи після розбору для стану маршруту, перевірок і запису. Схему поля можна повторно використати в `query.param`.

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

## Віртуальні маршрути для діалогових вікон {#virtual-routes}

Іноді діалогове вікно треба закривати кнопкою «Назад», хоча воно не має власного шляху. Тут `filters` стежить за `?dialog=filters`, а `preview` просто зберігає ідентифікатор у пам’яті. Власні обробники `open` і `close` працюють, коли ви їх викликаєте. Якщо URL змінюється в інший спосіб, вікно реагує без повторного запису в історію.

Усередині `checkOpened` читайте `route.query` з аргументу. Там містяться запропоновані фільтри. Тож за наявності незбережених змін `beforeClose` може відхилити перехід назад і зберегти відповідність між вікном та URL. В інших місцях `router.query` далі відображає поточний URL. Залишайте `checkOpened` синхронним і не змінюйте в ньому стан.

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

Поки `dirty` має значення true, `blockHistoryWhile` запитує підтвердження перед виходом. Зніміть блокування до виклику `retry()`, інакше воно спрацює знову. Активне блокування також вмикає стандартне попередження браузера під час закриття вкладки.

`history.block` перехоплює переходи й повертає функцію зняття блокування. `blockHistoryWhile` також приймає `AbortSignal` для очищення. Щоб показати стан блокування, читайте `isBlocked`, `blockersCount` або `lastBlockedTx`. Для журналу завершених переходів використайте `history.listen` і читайте `action` та `location`.

Роутер знищує історію, яку створив сам. Якщо ви передали її ззовні, знищте самостійно. Для однієї історії запускайте один роутер і змінюйте її через його API, щоб кнопки «Назад» і «Вперед» знаходили потрібні записи.

## Окремий роутер для кожного запиту до сервера {#request-scoped-routing-and-di}

Через токен `ROUTER` моделі одного кореня мають доступ до спільного роутера. На сервері для кожного запиту зареєструйте фабрику в новому [інжекторі](di.md). Почніть історію з URL вхідного запиту. Інжектор звільнить роутер. Історію в прикладі створено окремо, тому її теж звільняємо явно.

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

## Як завантажити проєкт або панель під час відкриття маршруту {#load-data-or-connect-a-module}

[Запит](queries.md) нижче читає ідентифікатор відкритого проєкту. Якщо змінити проєкт, зміниться ключ. Коли користувач залишить сторінку, функція поверне `null` і підписка припиниться. Скасуванням і кешуванням керує клієнт запитів.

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

Щоб завантажити [модуль](modules.md#load-a-feature-on-demand) під час входу, підключіть його в `afterOpen` і поверніть `connection.disconnect`. Якщо користувач піде до завантаження коду, панель не змонтується.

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
