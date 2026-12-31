# Перехід із MobX {#migrating-from-mobx}

У застосунку на Vite можна спробувати xmob, залишивши імпорти MobX. Спочатку перенаправте їх у Vite через `compat`. Коли застосунок пройде перевірки, [замініть імпорти у вихідних файлах на xmob](#finish-the-migration).

[Скопіювати промпт для переходу за допомогою ШІ](#migrate-with-an-ai-agent)

## Установіть адаптер для свого фреймворку {#install-xmob}

Виберіть вкладку свого фреймворку. Залиште пакети MobX і наявний плагін React чи Solid. Вони ще потрібні для першої перевірки.

::: code-group

```sh [Solid]
npm install @xmob/core @xmob/solid
npm install -D @xmob/vite-plugin
```

```sh [React]
npm install @xmob/core @xmob/react
npm install -D @xmob/vite-plugin
```

:::

## Перенаправте імпорти у Vite {#mobx-imports}

Відкрийте `vite.config.ts` й додайте `xmob(...)` до списку плагінів. Виберіть пакети, які справді імпортує застосунок.

::: code-group

```ts [Solid]
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import xmob from '@xmob/vite-plugin';

export default defineConfig({
  plugins: [xmob({ compat: ['mobx', 'mobx-solid'] }), solid()],
});
```

```ts [React]
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';

export default defineConfig({
  plugins: [xmob({ compat: ['mobx', 'mobx-react-lite'] }), react()],
});
```

:::

Залиште імпорти компонентів і сховищ без змін. Vite перенаправляє лише назви, що повністю збігаються із записом у `compat`. Виклик `xmob()` без параметрів не змінює імпорти MobX.

| Наявний імпорт    | Що завантажує Vite |
| ----------------- | ------------------ |
| `mobx`            | `@xmob/core/mobx`  |
| `mobx-solid`      | `@xmob/solid`      |
| `mobx-react-lite` | `@xmob/react`      |

`tsconfig.json` можна не змінювати. TypeScript і далі використовує декларації встановлених пакетів MobX. Перевірка за типами xmob почнеться після заміни імпортів.

## Перевірте застосунок до зміни вихідного коду {#run-your-existing-application}

1. Перезапустіть сервер розробки. Відкрийте сторінку, яка читає сховище, змініть значення й перевірте, чи видно зміну на сторінці.
2. Запустіть звичні тести й робочу збірку.
3. Для застосунку із серверним рендерингом відкрийте сторінку напряму й перевірте, чи браузер виконує гідратацію та реагує на натискання.

[Плагін Vite](vite.md#mobx-compatibility) перенаправляє імпорти також у воркерах і вкладених залежностях. Якщо тест або сервер поводиться інакше, ніж браузер, перевірте, чи Vitest або SSR не використовує окрему конфігурацію. Застосуйте скрізь однакові налаштування Vite.

## Що може потребувати змін {#compatibility-boundary}

xmob реалізує [частину API MobX](api.md). Спочатку перевірте пакети, що викликають приватні функції MobX або перевіряють належність до певного класу через `instanceof`.

- **Діагностика.** У режимі розробки `configure` може попереджати про записи поза діями. Значення `enforceActions` — `never` за замовчуванням, `observed` або `always`. Переглядайте стан застосунку через [xmob DevTools для Chrome](devtools.md). У робочій збірці шукайте [код помилки](errors/index.md). xmob не підтримує протокол MobX DevTools, `spy`, `intercept`, `observe` та глобальний планувальник реакцій.
- **Сховища.** Замініть старі декоратори TypeScript стандартними на кшталт `@observable accessor` або явними анотаціями. Для глибокого перетворення об’єктів і колекцій потрібні дані без циклів. Для зовнішніх об’єктів із циклами чи приватним станом використайте `observable.ref`. `toJS` зберігає зворотні посилання, додані після перетворення.
- **Реакції.** Виконуються синхронно й відстежують читання до першого `await`. Подальші записи обгорніть у дію. Незалежні реакції можуть виконуватися в іншому порядку. Якщо результат залежить від порядку, спробуйте [обчислюваний гетер](computed.md). Перебір колекції може створити підписку на всю колекцію.
- **Компоненти.** Плагін React розпізнає синхронні функціональні компоненти в JSX-файлах. Окремо перевірте класові компоненти й власні фабрики компонентів. У Solid діють звичайні правила володіння й оновлення окремих виразів.
- **Залежності.** Перевірте робочу збірку на наявність другого середовища виконання. MobX і xmob відстежують зміни незалежно. Бібліотека може містити власну копію MobX або оминати псевдонім через імпорт із підшляху. Пакети на кшталт `mobx-view-model` зберігають власні точки входу.

### Якщо застосунок і модулі випускаються окремо {#upgrading-independent-bundles}

Поточна версія `@xmob/core` використовує версію 4 протоколу графа залежностей. Якщо застосунок і [окремо зібрані модулі](modules.md#independent-bundles) мають спільний стан чи сервіси, оновіть ядро в кожній збірці й розгорніть їх разом. Версії 3 й 4 мають різні черги реакцій і контексти впровадження. Якщо копія ядра одна, можна залишити поточні налаштування.

Викличте `makeObservable` або `makeAutoObservable`, перш ніж застосувати seal чи freeze до екземпляра. Для метаданих xmob додає неперелічувану властивість із ключем-символом. Її бачать `Reflect.ownKeys` і `Object.getOwnPropertySymbols`. Для перелічуваних рядкових ключів використовуйте `Object.keys`, а для перевірки спостережуваних полів — [функції перевірки](api/is-observable.md).

### Заміна refBox і старого API Signals {#migrating-from-signals}

Замініть `refBox(value)` на `observable.box(value, { deep: false })` й імпортуйте `observable` з `@xmob/core`. Наявні виклики `.get()` і `.set(next)` залиште без змін. Якщо проєкт використовує `@xmob/queries`, `@xmob/queries-api` або `@xmob/routing`, оновіть їх разом із ядром.

::: details Якщо код імпортує @xmob/core/signals

Точку входу `@xmob/core/signals` видалено до версії 1.0. Замініть виклики на кшталт `count()` за таблицею нижче. Спільний граф і контекст упровадження теж змінилися, тож перезберіть основний застосунок разом із мікрофронтендами.

Приватні хуки `$mobx`, `_getGlobalState` і `_isComputingDerivation` доступні лише через псевдонім `mobx`. У власному коді використовуйте [публічні функції перевірки](api/is-observable.md).

| Попередній код                            | Відповідник у ядрі                                                          |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| `signal(value)` із `@xmob/core/signals`   | `observable.box(value, { deep: false })`                                    |
| `count()`, `count.set(n)`                 | `count.get()`, `count.set(n)`                                               |
| `count.update(n => n + 1)`                | `runInAction(() => count.set(count.get() + 1))`                             |
| `count.asReadonly()`                      | Передайте `count.get` як функцію лише для читання                           |
| `computed(read, { equal })`               | `computed(read, { equals: equal })` і читання через `.get()`                |
| `effect(cleanup => ...)`, `ref.destroy()` | `autorun(({ onCleanup }) => ...)`, потім викличте повернену функцію зупинки |
| `batch(fn)`                               | `transaction(fn)`                                                           |

[Обчислюване значення](computed.md) кешує результат за наявності підписників, а також під час дії чи транзакції. Щоб самостійно порівнювати значення в box, використайте `observable.box(value, { deep: false, equals })`. Параметри, які приймають стандартний `AbortSignal`, і власні примітиви Solid працюють як раніше.

:::

## Перенесення компонента з mobx-view-model {#replacing-a-view-model}

Якщо замінюєте `mobx-view-model` моделями компонентів xmob, почніть з одного компонента. Інакше [перейдіть до заміни імпортів](#finish-the-migration).

І React, і Solid використовують `component(Model, view)` із `@xmob/core`. Оголосіть компонент поза функцією рендерингу. Конструктор моделі отримує пропси. Модель може викликати `inject` в ініціалізаторі поля чи конструкторі.

Реєструйте локальні спільні сервіси через `inject.scoped(Service, ...args)` у звичайному класі моделі. Для явного налаштування області передайте `{ injector: root, providers: [Images] }` у [`component`](api/component.md#parameters-and-result). Третій аргумент також приймає [`fallback`](api/component.md#fallback).

Під час оновлення з версії, у якій був `@inject.model`, видаліть декоратор: перенесіть батьківський інжектор і явно задані провайдери в параметри `component` або `createModel`, або використовуйте `inject.scoped` для локальних сервісів-класів. У моделях, створених через `inject`, `inject.factory` або `inject.lazy`, реєструйте додаткові токени в поточному інжекторі моделі до першого звернення. Використовуйте `inject.provide(Service, ...args)`, якщо сервіс потрібен лише вкладеним компонентам.

Під час оновлення xmob замініть попередній пошук через `inject(Token)` на `inject.get(Token)` або `inject.optional(Token)`. Замість `inject(DestroyRef)` використовуйте `inject.get(Injector)`. Оновіть core, адаптер і плагін Vite разом.

```tsx
import { component, inject } from '@xmob/core';

class Images {
  avatar(id: string) {
    return '/api/avatar/' + encodeURIComponent(id);
  }
}

class Avatar {
  private images = inject.scoped(Images);

  constructor(readonly props: { id: string }) {}

  get url() {
    return this.images.avatar(this.props.id);
  }
}

export const Photo = component(Avatar, (avatar) => <img alt="Account" src={avatar.url} />);
```

Після зміни `props.id` екземпляр `Avatar` зберігається. Передайте початкове значення в конструктор сервісу через `inject.scoped(Service, props.id)`: наступні виклики повернуть той самий сервіс. Щоб читати актуальне значення, передайте сам об’єкт props або функцію-гетер. Для повторного створення всієї моделі після зміни ID використовуйте `key` у React або keyed boundary у Solid. Для перезапуску роботи з очищенням використовуйте [`autorun` з очищенням](reactions.md#restart-work-when-inputs-change). У [тесті `autorun`](../tests/solid-di.test.ts) перевіряються скасування запиту та обробка запізнілої відповіді.

| Що робить поточний код                                              | Як це зробити в xmob                                                                                            |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `withPropsViewModel` і передані дані                                | `component(Model, view)` і `constructor(readonly props: Props)`                                                 |
| Дати кожному компоненту модель, доступну дочірнім компонентам       | Під час кожного монтування створюється модель. Дочірні компоненти отримують її через `inject.get(ParentModel)`. |
| Використовувати спільний сервіс у піддереві                         | Викличте `inject.scoped(Images)` у моделі найближчого спільного предка.                                         |
| Використати інжектор модуля                                         | Передайте `{ injector: connection.injector }` у кореневий `component` модуля.                                   |
| Один раз виконати код у браузері                                    | Визначте `onMount(signal: AbortSignal)` у моделі.                                                               |
| `unmountSignal`                                                     | `inject.get(Injector).signal`                                                                                   |
| Скасувати операцію або припинити підписку                           | Використайте `autorun(({ onCleanup }) => ...)`, `Injector.onDestroy` або `ngOnDestroy`.                         |
| Знайти дочірній компонент за ідентифікатором і викликати його метод | Винесіть спільну дію в сервіс найближчого спільного предка.                                                     |

xmob оновлює той самий об’єкт пропсів на місці. Щоб бачити поточний ідентифікатор, читайте `this.props.id` у гетері, обробнику `autorun` або JSX. Копія в полі, створена в конструкторі, збереже початкове значення. Пропси відстежуються лише на першому рівні, тому посилання на об’єкти й функції зберігаються. Локальні зміни тримайте в окремих спостережуваних полях.

- **React і Solid.** Без `fallback` сервер поверне повну розмітку компонента. З `fallback: null` модель створюється лише в браузері. React застосовує зміни пропсів до відображення сторінки.
- **API браузера.** З `xmob()` в обох фреймворках окремі виклики `fetch`, `setTimeout` й `setInterval` у конструкторах моделей чекають на монтування. Використовуйте [`onMount(signal)`](ssr.md#custom-startup-with-onmount) для власних клієнтів, викликів зі збереженням результату й операцій, які раніше запускалися в ініціалізаторах полів. Щоб перезапускати операцію після зміни пропса, використайте [`autorun` з `onCleanup`](reactions.md#restart-work-when-inputs-change).
- **Solid.** Поточний власник у Solid володіє й інжектором моделі. Дочірні елементи JSX обчислюються ліниво, тому можуть знайти батьківську модель. Щоб створити нову модель після зміни ідентифікатора, використайте блок із ключем у Solid або `key` у React.
- **Спільні сервіси.** За інжектор, переданий у `component` або `createModel`, відповідає код, який його створив. Викличте `destroy()`, коли робота застосунку або запит завершиться.

У [`FileList`](../examples/file-list.tsx) та [його моделях](../examples/review.ts) показано, як [надати спільний сервіс дочірнім компонентам](scopes.md).

## Перейдіть на прямі імпорти з xmob {#finish-the-migration}

У Solid функція `obs` застаріла. Якщо ви підключили `xmob()`, приберіть обгортку й [читайте спостережувані поля прямо в JSX](solid.md#keep-reads-inside-reactive-expressions).

```diff
- import { obs } from 'mobx-solid';

  function Counter() {
-   const count = obs(() => store.count);
-   return <span>{count()}</span>;
+   return <span>{store.count}</span>;
  }
```

Замініть решту імпортів MobX на прямі імпорти з xmob, зокрема імпорти типів і повторні експорти. Імпортуйте сховища з публічної точки входу `@xmob/core`.

```diff
- import { makeAutoObservable, reaction } from 'mobx';
+ import { makeAutoObservable, reaction } from '@xmob/core';

- import { observer } from 'mobx-react-lite';
+ import { observer } from '@xmob/react';
```

Повторіть перевірку типів, тести й робочу збірку. Перш ніж видалити старі пакети, перевірте, чи якась залежність досі імпортує їх або вказує в `peerDependencies`.

Залиште `xmob({ compat: ['mobx'] })`, якщо хоча б одна бібліотека досі імпортує `mobx`. Коли перейде остання бібліотека, приберіть `compat` і залиште [`xmob()` поруч із плагіном фреймворку](getting-started.md#add-xmob-to-an-existing-app).

## Перехід за допомогою ШІ-агента {#migrate-with-an-ai-agent}

Якщо користуєтеся ШІ-агентом для роботи з кодом, надайте йому доступ до проєкту й вставте цей промпт.

::: code-group

```text [Migrate]
Migrate this project from MobX to xmob.

Read the official documentation first.

https://js2me.github.io/xmob/migration.html
https://js2me.github.io/xmob/api.html
https://js2me.github.io/xmob/vite.html

Analyze the project's dependencies, source code, framework,
Vite configuration and test setup before making changes.

1. Identify every MobX dependency, import, re-export,
   decorator and third-party integration.

2. Install @xmob/core, @xmob/vite-plugin and the appropriate
   framework adapter using the existing package manager.

3. Enable compatibility in the existing Vite configuration.
   For Solid use xmob({ compat: ['mobx', 'mobx-solid'] }).
   For React use xmob({ compat: ['mobx', 'mobx-react-lite'] }).

4. Replace MobX observe calls with reaction before testing compat.
   For example, change
   observe(store, 'id', change => load(change.newValue))
   to reaction(() => store.id, id => load(id)).
   Dispose of the reaction at the same point. Use
   { fireImmediately: true } only if the original listener ran
   on subscription. Adapt and test handlers that rely on every
   mutation, since reaction sees only the final value after an action.
   Keep the other imports and MobX packages in place for now.
   Run the existing tests and verify application behavior.

5. In Solid with xmob() tracking enabled, replace deprecated
   obs wrappers with direct JSX reads or Solid's createMemo.
   Replace remaining application imports from mobx with @xmob/core,
   mobx-solid with @xmob/solid and mobx-react-lite with
   @xmob/react. Include type imports and re-exports.

6. Identify unsupported APIs and migrate them using documented
   xmob equivalents. Preserve application behavior, reactivity,
   component lifecycles and cleanup semantics.

7. Remove unnecessary MobX dependencies. Keep compat enabled
   only for third-party dependencies that still require it.

8. Run type checking, tests and production builds. Verify SSR,
   hydration and workers where applicable. Check that the
   application does not bundle multiple reactive runtimes.

Preserve existing business logic, architecture and unrelated
user changes. Do not introduce unnecessary abstractions,
TypeScript path aliases, mocks or weakened tests.

Complete the migration and fix any regressions you introduce.

Report the changes, verification results, remaining MobX
dependencies and any unresolved compatibility issues.
```

:::
