# Перехід із MobX {#migrating-from-mobx}

Якщо ваш проєкт використовує Vite, спочатку перевірте роботу застосунку з xmob. Параметр `compat` дає Vite змогу завантажувати xmob за наявними імпортами MobX. Після перевірки [замініть імпорти у вихідних файлах](#finish-the-migration).

[Скопіювати промпт для переходу за допомогою ШІ](#migrate-with-an-ai-agent)

## Установіть адаптер для свого фреймворку {#install-xmob}

Виберіть вкладку свого фреймворку й установіть пакети xmob. Залиште плагін React або Solid у конфігурації Vite. Пакети MobX поки що потрібні TypeScript для перевірки типів.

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

У файлі `vite.config.ts` додайте `xmob(...)` перед плагіном фреймворку. У параметрі `compat` перелічіть пакети MobX, які використовують застосунок і його залежності.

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

Vite перенаправляє імпорт, якщо його шлях повністю збігається з назвою пакета в `compat`. Імпорти з підкаталогів пакета залишаються без змін. Якщо викликати `xmob()` без параметрів, Vite завантажить оригінальні пакети MobX.

| Наявний імпорт    | Що завантажує Vite                                |
| ----------------- | ------------------------------------------------- |
| `mobx`            | `@xmob/core/mobx` з підтримкою старих декораторів |
| `mobx-solid`      | `@xmob/solid`                                     |
| `mobx-react-lite` | `@xmob/react`                                     |

Змінювати `tsconfig.json` не потрібно. TypeScript почне перевіряти код за типами xmob, коли ви заміните імпорти у вихідних файлах.

## Перевірте застосунок до зміни вихідного коду {#run-your-existing-application}

Якщо застосунок використовує `observe` з MobX, замініть ці виклики до першого запуску. xmob не експортує `observe`. Наприклад, щоб завантажувати дані в разі зміни `store.id`, використовуйте [`reaction`](api/reaction.md).

```diff
- import { observe } from 'mobx';
+ import { reaction } from 'mobx';

- const stop = observe(store, 'id', change => load(change.newValue));
+ const stop = reaction(() => store.id, id => load(id));
```

На цьому етапі імпорт із `mobx` обробляє `compat`. Викликайте `stop()` там, де ви скасовували підписку на `observe`. Якщо обробник має спрацьовувати одразу під час підписки, передайте в `reaction` третій аргумент `{ fireImmediately: true }`.

Перевірте, чи потрібні обробнику проміжні значення. Наприклад, якщо за одну дію `store.id` змінюється з `1` на `2`, а потім на `3`, `observe` викликає `load(2)` і `load(3)`. Реакція спрацьовує після завершення дії та викликає лише `load(3)`.

Тепер перевірте основні сценарії застосунку.

1. Перезапустіть сервер розробки. Відкрийте сторінку, яка читає сховище, змініть значення й перевірте, чи видно зміну на сторінці.
2. Запустіть звичні тести й робочу збірку.
3. Для застосунку із серверним рендерингом відкрийте сторінку напряму й перевірте, чи браузер виконує гідратацію та реагує на натискання.

[Плагін Vite](vite.md#mobx-compatibility) перенаправляє імпорти також у воркерах і вкладених залежностях. Якщо тест або сервер поводиться інакше, ніж браузер, перевірте, чи Vitest або SSR не використовує окрему конфігурацію. Застосуйте скрізь однакові налаштування Vite.

## Що може потребувати змін {#compatibility-boundary}

xmob реалізує [частину API MobX](api.md). Спочатку перевірте пакети, що викликають приватні функції MobX або перевіряють належність до певного класу через `instanceof`.

- **Діагностика.** У режимі розробки [`configure`](api/configure.md) дає змогу ввімкнути попередження про прямі зміни спостережуваних значень. Параметр `enforceActions` приймає значення `'never'` (за замовчуванням), `'observed'` і `'always'`. Перевіряйте стан застосунку в [xmob DevTools для Chrome](devtools.md). Для помилок у продакшен-збірці є [довідник кодів](errors/index.md).
- **Обмеження API.** xmob не підтримує протокол MobX DevTools, функції `spy`, `intercept`, `observe` і глобальне налаштування планувальника реакцій.
- **Декоратори.** Доки в `compat` є `'mobx'`, плагін підтримує старий синтаксис декораторів із `makeObservable(this)`. Перш ніж вимкнути цей режим, перейдіть на [стандартні декоратори](stores.md#standard-decorators), наприклад `@observable accessor`, або задайте анотації явно.
- **Дані.** Перед глибоким перетворенням об’єктів і колекцій переконайтеся, що в них немає циклічних посилань. Для сторонніх об’єктів із такими посиланнями чи прихованими полями використовуйте `observable.ref`. Функція `toJS` зберігає зворотні посилання, які ви додали після перетворення.
- **Реакції.** За замовчуванням реакції виконуються синхронно. xmob відстежує поля, які функція читає до першого `await`. Після `await` оновлюйте дані через [`runInAction`](api/run-in-action.md). Під час перебору колекції реакція може підписатися на всю колекцію.
- **Порядок оновлень.** Незалежні реакції можуть спрацьовувати в іншому порядку. Якщо одна реакція обчислює дані для іншої, винесіть обчислення в [гетер](computed.md).
- **Обробка помилок.** [`autorun` повідомляє про помилку функції в консолі](errors/12.md) і зберігає підписку. Щоб отримати початкову помилку в робочій збірці, передайте `onError`. Необроблена помилка в `reaction` зупиняє цю підписку.
- **Компоненти.** [Плагін xmob для Vite](vite.md) розпізнає синхронні функціональні компоненти React у файлах JSX і TSX. Для класових компонентів і власних фабрик перевірте інтеграцію окремо. У Solid [читайте спостережувані поля в реактивних виразах](solid.md#keep-reads-inside-reactive-expressions).
- **Залежності.** Переконайтеся, що до продакшен-збірки не потрапили одночасно MobX і xmob. Вони відстежують зміни незалежно. У сторонній бібліотеці може залишитися власна копія MobX або імпорт із підкаталогу, на який не діє `compat`. Перевірте й імпорти з окремих пакетів, наприклад `mobx-view-model`.

### Якщо застосунок і модулі випускаються окремо {#upgrading-independent-bundles}

Поточна версія `@xmob/core` використовує версію 5 протоколу графа залежностей. Якщо застосунок і [окремо зібрані модулі](modules.md#independent-bundles) мають спільний стан чи сервіси, оновіть ядро в кожній збірці й розгорніть їх разом. Протокол версії 5 має власну чергу реакцій і контекст впровадження, ізольовані від версії 4 й попередніх версій. Якщо копія ядра одна, можна залишити поточні налаштування.

Під час поетапного оновлення навіть дві версії ядра з протоколом 5 можуть викликати підписників у різному порядку. Це можливо, якщо окремий запис оновлює спільне значення `computed`, а під час підключення нового джерела обробник змінює дані чи запускає реакцію в старій збірці. Доки версії ядра різняться, обгорніть початковий запис у `transaction(() => source.set(value))`, щоб відкласти перерахунок.

Викликайте `makeObservable` або `makeAutoObservable` до того, як забороните додавати властивості об’єкта. Для зберігання метаданих xmob додає неперелічувану властивість із символьним ключем. Її повертають `Reflect.ownKeys` і `Object.getOwnPropertySymbols`. Щоб отримати лише перелічувані рядкові ключі, використовуйте `Object.keys`. Визначити, які поля відстежує xmob, допоможуть [функції перевірки](api/is-observable.md).

### Заміна refBox і старого API Signals {#migrating-from-signals}

Замініть `refBox(value)` на `observable.box(value, { deep: false })` й імпортуйте `observable` з `@xmob/core`. Наявні виклики `.get()` і `.set(next)` залиште без змін. Якщо проєкт використовує `@xmob/queries`, `@xmob/queries-api` або `@xmob/routing`, оновіть їх разом із ядром.

::: details Якщо код імпортує @xmob/core/signals

Точку входу `@xmob/core/signals` видалено до версії 1.0. Замініть виклики на кшталт `count()` за таблицею нижче. Спільний граф і контекст упровадження теж змінилися, тож перезберіть основний застосунок разом із мікрофронтендами.

Для сумісності з бібліотеками MobX плагін надає доступ до символу `$mobx` і функцій `_getGlobalState` і `_isComputingDerivation` через імпорт із `mobx`. У власному коді використовуйте [публічні функції перевірки](api/is-observable.md).

| Попередній код                            | Відповідник у ядрі                                             |
| ----------------------------------------- | -------------------------------------------------------------- |
| `signal(value)` із `@xmob/core/signals`   | `observable.box(value, { deep: false })`                       |
| `count()`, `count.set(n)`                 | `count.get()`, `count.set(n)`                                  |
| `count.update(n => n + 1)`                | `runInAction(() => count.set(count.get() + 1))`                |
| `count.asReadonly()`                      | Передайте `count.get` як функцію лише для читання              |
| `computed(read, { equal })`               | `computed(read, { equals: equal })` і читання через `.get()`   |
| `effect(cleanup => ...)`, `ref.destroy()` | `const stop = autorun(({ onCleanup }) => ...)`, потім `stop()` |
| `batch(fn)`                               | `transaction(fn)`                                              |

[Обчислюване значення](computed.md) кешує результат за наявності підписників, а також під час дії чи транзакції. Щоб самостійно порівнювати значення в box, використайте `observable.box(value, { deep: false, equals })`. Параметри, які приймають стандартний `AbortSignal`, і власні примітиви Solid працюють як раніше.

:::

## Перенесення компонента з mobx-view-model {#replacing-a-view-model}

Якщо ви використовуєте `mobx-view-model`, почніть із перенесення одного компонента. Якщо цієї залежності немає, [переходьте до заміни імпортів](#finish-the-migration).

У React і Solid оголосіть компонент на рівні модуля через `component(Model, view)` із `@xmob/core`. Конструктор моделі отримує пропси. Отримати сервіс через `inject.get` можна під час ініціалізації поля або в конструкторі.

Реєструйте локальні спільні сервіси через `inject.scoped(Service, ...args)` у звичайному класі моделі. Для явного налаштування області передайте `{ injector: root, providers: [Images] }` у [`component`](api/component.md#parameters-and-result). Третій аргумент також приймає [`fallback`](api/component.md#fallback).

Якщо в коді залишився декоратор `@inject.model`, видаліть його. Перенесіть `injector` і `providers` в параметри `component` або `createModel`. Якщо сервіс потрібен лише дочірнім компонентам, зареєструйте його через `inject.provide(Service, ...args)`. У моделях, створених через `inject`, `inject.factory` або `inject.lazy`, зареєструйте додаткові токени в інжекторі самої моделі до першого звернення до них.

Якщо в проєкті вже є код на старій версії xmob, оновіть `@xmob/core`, адаптер і плагін Vite разом. Для пошуку зареєстрованої залежності замініть `inject(Token)` на `inject.get(Token)` або `inject.optional(Token)`. Замість `inject(DestroyRef)` використовуйте `inject.get(Injector)`.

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

Після зміни `props.id` екземпляр `Avatar` зберігається. Передайте початкове значення в конструктор сервісу через `inject.scoped(Service, props.id)`: наступні виклики повернуть той самий сервіс. Щоб читати актуальне значення, передайте сам об’єкт props або функцію-гетер. Для повторного створення всієї моделі після зміни ID використовуйте `key` у React або `<Show keyed>` у Solid. Для перезапуску роботи з очищенням використовуйте [`autorun` з очищенням](reactions.md#restart-work-when-inputs-change). У [тесті `autorun`](../tests/solid-di.test.ts) перевіряються скасування запиту та обробка запізнілої відповіді.

| Що робить поточний код                                              | Як це зробити в xmob                                                                                            |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `withPropsViewModel` і передані дані                                | `component(Model, view)` і `constructor(readonly props: Props)`                                                 |
| Дати кожному компоненту модель, доступну дочірнім компонентам       | Під час кожного монтування створюється модель. Дочірні компоненти отримують її через `inject.get(ParentModel)`. |
| Використовувати спільний сервіс у піддереві                         | Викличте `inject.scoped(Images)` у моделі найближчого спільного предка.                                         |
| Використати інжектор модуля                                         | Передайте `{ injector: connection.injector }` у кореневий `component` модуля.                                   |
| Один раз виконати код у браузері                                    | Додайте в модель метод [`onMount(signal: AbortSignal)`](api/component.md#lifetime).                             |
| `unmountSignal`                                                     | `inject.get(Injector).signal`                                                                                   |
| Скасувати операцію або припинити підписку                           | Використайте `autorun(({ onCleanup }) => ...)`, `Injector.onDestroy` або `ngOnDestroy`.                         |
| Знайти дочірній компонент за ідентифікатором і викликати його метод | Винесіть спільну дію в сервіс найближчого спільного предка.                                                     |

Під час оновлення пропсів xmob змінює поля в тому самому об’єкті. Щоб отримати актуальний ID, читайте `this.props.id` у гетері, у `autorun` або в JSX. Якщо скопіювати ID в окреме поле в конструкторі, там залишиться початкове значення. xmob зберігає посилання на вкладені об’єкти й функції. Для локального стану моделі використовуйте окремі спостережувані поля.

- **React і Solid.** Без `fallback` сервер поверне повну розмітку компонента. З `fallback: null` модель створюється лише в браузері. React застосовує зміни пропсів до відображення сторінки.
- **Браузерні API.** В обох фреймворках `xmob()` відкладає окремі виклики `fetch`, `setTimeout` і `setInterval` у конструкторах моделей до монтування. Перенесіть у [`onMount(signal)`](api/component.md#lifetime) запуск власних клієнтів, операції з ініціалізаторів полів і виклики, результат яких потрібно зберегти. Щоб повторювати операцію в разі зміни пропса, використовуйте [`autorun` з `onCleanup`](reactions.md#restart-work-when-inputs-change).
- **Solid.** Поточний власник у Solid володіє й інжектором моделі. Дочірні елементи JSX обчислюються ліниво, тому можуть знайти батьківську модель. Щоб створити нову модель після зміни ідентифікатора, використайте `<Show keyed>` у Solid або `key` у React.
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
