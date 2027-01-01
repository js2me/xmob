# Маршрутизація й навігація {#routing-and-navigation}

У `@xmob/routing` поточний маршрут, шлях і параметри рядка запиту — спостережувані дані. Під час переходу до іншого проєкту можна [завантажити його дані](#load-data-or-connect-a-module) ще до монтування компонента.

```sh
npm install @xmob/core @xmob/routing
```

Якщо потрібно перевіряти чи перетворювати параметри URL, установіть [Zod](https://zod.dev/) окремо. Маршрути й читання рядків з URL працюють без нього.

```sh
npm install 'zod@^4.1.1'
```

## Оголошення маршрутів і передавання параметрів {#declare-routes}

Створіть роутер і оголосіть маршрути, потрібні під час запуску. До першого рендерингу дочекайтеся `router.start()`, щоб відкрити сторінку за поточною URL-адресою. Повторний виклик `start()` не запускає роутер заново.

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

Виклик `user.open` відкриває другу сторінку списку файлів користувача `42`. Потім `user.update` змінює лише номер сторінки. В адресі `/users/42?tab=files&page=3` зберігаються ідентифікатор користувача й вибрана вкладка.

- `open` додає запис до історії. `update` замінює поточний запис, зберігаючи решту параметрів шляху й рядка запиту, фрагмент і стан. Щоб зберегти попередній запис, передайте `replace: false`. Щоб скинути попередні параметри запиту, вкажіть `mergeQuery: false`.
- Метод `createUrl` формує URL без переходу. Щоб посилання працювало й у разі навігації через `#`, передайте URL у `router.history.createHref(url)`. Якщо адреса вже відома, викличте `router.navigate({ url, query, hash, state, replace })`.
- Роутер та історія мають методи `back()`, `forward()` і `go(delta)`. У разі успішного переходу `await` поверне `true`. Якщо перехід заборонили, скасували або замінили новим, ви отримаєте `false`. У разі помилки `await` викине виняток.
- Група відкрита, доки відкритий хоча б один її маршрут або його нащадок. У прикладі `pages.open()` відкриває вказаний в `index` маршрут `home`. Без `index` роутер шукає маршрут з `index: true`, потім першу доступну підгрупу. Якщо відповідного маршруту немає, `canNavigate` дорівнює `false`.

## Як URL зіставляється з вкладеними маршрутами {#matching-and-nested-paths}

Роутер відкриває всі маршрути, що збігаються з повним шляхом, та їхніх батьків. Для `/users/new` у `router.matches` можуть бути і `/users/new`, і `/users/:id`.

У першому прикладі для `/users/42/unknown` немає маршруту. Властивість `router.isNotFound` набуде значення `true`, і застосунок зможе показати сторінку 404. При цьому [віртуальний маршрут](#virtual-routes) може залишатися відкритим.

Вибирайте сторінку за `isOpened`. Щоб підсвітити розділ меню за початком шляху, використовуйте `isPathMatched`. У `path` зберігається частина шляху, що збіглася, у `params` — декодовані параметри. Якщо шлях не збігся, обидві властивості дорівнюють `null`. Переглянути дерево маршрутів можна через `parent`, `children` і `hasOpenedChildren`.

Метод `matchPath(path?)` перевіряє точний збіг без переходу. У прикладі `baseUrl` задає спільний префікс `/app`, а функція `params` перетворює рядковий `id` на число `projectId`.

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

Дочірній маршрут успадковує параметри шляху й схему рядка запиту батьківського маршруту. Функція `params` може перетворити рядки або масиви рядків із URL-адреси чи відхилити збіг, повернувши `false` або `null`. У прикладі `project` не відкриється для `/app/projects/new`, оскільки `new` не складається з цифр.

Маршрути можна додавати й після запуску. Змінивши дерево, виконайте `await router.ready`, щоб дочекатися повторної перевірки поточного URL. Щоб видалити гілку, викличте `route.destroy()` або передайте `signal` під час оголошення маршруту й скасуйте його пізніше.

## Як перевірити доступ до відкриття сторінки {#guard-a-transition}

Перед відкриттям `/account` роутер перевіряє сеанс у `beforeOpen`. Якщо сервер поверне `401`, роутер перенаправить користувача на `/login`. Після успішної перевірки `afterOpen` відкриє з’єднання з `/api/activity`.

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

Роутер одночасно оновлює URL і стан маршрутів. Обробник `afterOpen` отримує новий сигнал, який зберігається під час викликів `afterUpdate`. Коли маршрут закривається, роутер надсилає сигнал скасування. У прикладі обробник `abort` викликає `source.close()`.

Потім роутер виконує функцію очищення з `afterOpen` і викликає `afterClose`. Якщо обробник викине виняток, код, який ініціював перехід, отримає помилку, хоча сам перехід уже відбувся.

Через `checkOpened` можна задати додаткову умову відкриття маршруту. Якщо шлях збігся, але `checkOpened` повернув `false`, параметри шляху залишаться доступними в `params`, а `isOpened` дорівнюватиме `false`.

## Параметри рядка запиту {#work-with-query-parameters}

Початкові значення параметрів можна прочитати в `router.query.data`. Щоб працювати з параметрами без роутера, передайте історію в `createQueryParams`.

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

Виклик `tag.set` додає до адреси два значення `tag`, а `query.update` змінює номер сторінки. Фрагмент `#items` зберігається.

- `query.set` замінює весь рядок запиту, `query.update` оновлює окремі поля, а `query.delete` видаляє їх. За замовчуванням усі три методи додають запис до історії. Виклик `tag.set` замінює поточний запис. Параметр `replace` змінює цю поведінку.
- Створюйте посилання через `query.createUrl(patch, path?)` або `field.createUrl(value)`. Оновлення параметрів зберігає фрагмент і запускає перевірки переходу.
- Початкове значення — рядок, масив рядків для повторюваного ключа або `undefined` для відсутнього. Запишіть `null`, `undefined` чи `[]`, щоб його видалити. `parseSearchString` і `buildSearchString` використовують `URLSearchParams`.

### Перевірка та перетворення параметрів із Zod {#validate-query-parameters-with-zod}

Для незалежних параметрів передайте в `query` набір схем Zod. Якщо потрібно перевірити кілька полів разом, використовуйте `z.object`. У прикладі `.refine` перевіряє, що дата початку не пізніша за дату завершення. TypeScript виведе типи для стану маршруту, перевірок переходу й запису. Схему поля можна використати й у `query.param`.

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

У `page.rawValue` зберігається рядок `'2'` із URL-адреси. У `page.value` після перетворення за схемою `pageNumber` зберігається число `2`.

- Скалярне поле читає перше значення. `z.coerce.number()` перетворює числа, а `z.stringbool()` обробляє прапорці на кшталт `false` та `0`. Поле-масив отримує всі значення. Навіть `tag=books` стає `['books']`.
- Відсутні ключі надходять як `undefined`. Дозвольте їх через `.optional()`, задайте типове значення через `.default(value)` або заміну для хибних даних через `.catch(value)`. Необроблена помилка валідації відхиляє перехід ще до запуску перевірок і зміни історії. Окремі поля проходять валідацію під час читання `.value`.
- Кожен відповідний маршрут виконує власну синхронну схему. Дочірні маршрути успадковують розібрані поля й можуть їх перевизначити. Об’єкт Zod також застосовує додаткові перевірки та правила для невідомих ключів.
- Перед записом значення в URL роутер викликає `.encode()` у схеми поля. Дати він записує у форматі ISO. Для власного формату, наприклад JSON, задайте `decode` та `encode` в [`z.codec()`](https://zod.dev/codecs). З одностороннім `.transform()` читання спрацює, а запис завершиться з помилкою.

## Віртуальні маршрути {#virtual-routes}

Віртуальний маршрут дає змогу відкрити діалогове вікно без окремого шляху. У прикладі `filters` залежить від параметра URL `dialog=filters`, а `preview` керується через `open()` і `close()`.

Під час переходу `route.query` в `checkOpened` містить параметри адреси призначення. Властивість `router.query.data` досі відображає поточний URL. Функція `checkOpened` має бути синхронною й без побічних ефектів. Щоб заборонити закриття діалогового вікна, поверніть `false` із `beforeClose`.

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

Доки `hasUnsavedFilters` дорівнює `true`, `router.back()` повертає `false` і діалогове вікно залишається відкритим. Після збереження фільтрів перехід назад закриває вікно. Під час переходу через історію браузера роутер не додає запису й не викликає обробників `open` та `close`. Вони спрацьовують лише в разі явного виклику однойменних методів.

## Історія й незбережені зміни {#choose-and-block-a-history}

У браузері роутер за замовчуванням використовує звичайні шляхи. Для адрес на кшталт `#/settings` підходить `createHashHistory()`. Для роботи в `iframe` передайте його `window` під час створення браузерної історії будь-якого з двох типів. На сервері роутер зберігає історію в пам’яті. Можна задати список адрес `initialEntries` і початкову позицію `initialIndex`.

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

Доки `dirty.get()` повертає `true`, спроба відкрити `/settings` запускає `blocker`. Якщо користувач згоден скасувати зміни, `dirty.set(false)` знімає блокування, а `tx.retry()` повторює перехід. Зніміть блокування до `retry()`, інакше перевірка спрацює знову.

Під час активного блокування браузер також може показати стандартне попередження в разі закриття вкладки.

Метод `history.block` перехоплює переходи й повертає функцію зняття блокування. Щоб зупинити `blockHistoryWhile`, викличте `stop()` або передайте `AbortSignal` і згодом надішліть сигнал скасування.

Перевірити стан блокування можна через `isBlocked`, `blockersCount` і `lastBlockedTx`. Для журналу переходів підпишіться через `history.listen`. Обробник отримає об’єкт із полями `action` і `location`.

Під час виклику `router.destroy()` роутер звільняє історію, яку створив сам. Якщо ви передали `history` під час створення роутера, викличте `history.destroy()` самостійно. Підключайте до історії лише один активний роутер. Змінюйте адресу через API історії, щоб кнопки «Назад» і «Вперед» вели до потрібних записів.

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

Для адреси `/projects/42` функція `resolvePage` поверне `{ projectId: '42', notFound: false }`. Виклик `root.destroy()` звільняє роутер. Історію, передану через `history`, потрібно звільнити окремо.

Для [SSR](ssr.md) дочекайтеся завершення рендерингу, перш ніж знищити корінь. У браузері оголосіть ті самі маршрути до гідратації.

## Завантаження даних або модуля під час відкриття маршруту {#load-data-or-connect-a-module}

Додайте `project.params?.id` до [ключа запиту](queries.md), щоб кожен проєкт мав окремий запис у кеші. Коли проєкт зміниться, `query` почне завантажувати його дані. Коли маршрут закриється, функція налаштувань поверне `null` і xmob відпишеться від запису.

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

Щоб [підключити модуль](modules.md#load-a-feature-on-demand), викличте `modules.connect` в `afterOpen`. Поверніть `connection.disconnect`, і роутер відключить модуль під час закриття маршруту. Якщо маршрут закриється до завершення завантаження, xmob не викличе `mount`.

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
