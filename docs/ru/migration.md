# Переход с MobX {#migrating-from-mobx}

Если ваш проект использует Vite, сначала проверьте, как приложение работает с xmob. Параметр `compat` позволяет Vite загружать xmob по существующим импортам MobX. Когда проверите приложение, [замените импорты в исходных файлах](#finish-the-migration).

[Скопировать промпт для переноса проекта с помощью ИИ](#migrate-with-an-ai-agent)

## Установка адаптера {#install-xmob}

Выберите вкладку своего фреймворка и установите пакеты xmob. Оставьте плагин React или Solid в конфигурации Vite. Пакеты MobX пока нужны TypeScript для проверки типов.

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

## Перенаправление импортов в Vite {#mobx-imports}

В файле `vite.config.ts` добавьте `xmob(...)` перед плагином фреймворка. В параметре `compat` перечислите пакеты MobX, которые используют приложение и его зависимости.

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

Vite перенаправляет импорт, если его путь целиком совпадает с именем пакета в `compat`. Импорты из подкаталогов пакета остаются без изменений. При вызове `xmob()` без параметров Vite загружает исходные пакеты MobX.

| Исходный импорт   | Что загружает Vite                                |
| ----------------- | ------------------------------------------------- |
| `mobx`            | `@xmob/core/mobx` с поддержкой старых декораторов |
| `mobx-solid`      | `@xmob/solid`                                     |
| `mobx-react-lite` | `@xmob/react`                                     |

Менять `tsconfig.json` не нужно. TypeScript начнёт проверять код по типам xmob, когда вы замените импорты в исходных файлах.

## Проверка приложения до замены импортов {#run-your-existing-application}

Если приложение использует `observe` из MobX, замените эти вызовы до первого запуска. xmob не экспортирует `observe`. Например, чтобы загружать данные при смене `store.id`, используйте [`reaction`](api/reaction.md).

```diff
- import { observe } from 'mobx';
+ import { reaction } from 'mobx';

- const stop = observe(store, 'id', change => load(change.newValue));
+ const stop = reaction(() => store.id, id => load(id));
```

На этом этапе импорт из `mobx` обрабатывает `compat`. Вызывайте `stop()` там же, где отписывались от `observe`. Если обработчик должен сработать сразу при подписке, передайте в `reaction` третий аргумент `{ fireImmediately: true }`.

Проверьте, нужны ли обработчику промежуточные значения. Например, если за одно действие `store.id` меняется с `1` на `2`, а затем на `3`, `observe` вызывает `load(2)` и `load(3)`. Реакция срабатывает после завершения действия и вызывает только `load(3)`.

Теперь проверьте основные сценарии приложения.

1. Перезапустите сервер разработки. Откройте страницу, которая читает данные из хранилища, измените одно поле и проверьте, что на странице появилось новое значение.
2. Запустите обычные тесты и соберите приложение для продакшена.
3. Если используете серверный рендеринг, откройте страницу по прямой ссылке. Проверьте, что после гидратации интерфейс реагирует на нажатия.

[Плагин Vite](vite.md#mobx-compatibility) перенаправляет импорты и в воркерах, и во вложенных зависимостях. Если в браузере всё работает, а на сервере или в тестах поведение отличается, проверьте отдельные конфигурации Vitest и SSR. Подключите в них те же настройки Vite.

## Что может потребовать доработки {#compatibility-boundary}

xmob поддерживает [часть API MobX](api.md). В первую очередь проверьте пакеты, которые вызывают внутренние функции MobX или проверяют экземпляры конкретных классов через `instanceof`.

- **Диагностика.** В режиме разработки [`configure`](api/configure.md) позволяет включить предупреждения о прямом изменении наблюдаемых значений. Параметр `enforceActions` принимает значения `'never'` (по умолчанию), `'observed'` и `'always'`. Проверяйте состояние приложения в [xmob DevTools для Chrome](devtools.md). Для ошибок в продакшен-сборке есть [справочник кодов](errors/index.md).
- **Ограничения API.** xmob не поддерживает протокол MobX DevTools, функции `spy`, `intercept`, `observe` и глобальную настройку планировщика реакций.
- **Декораторы.** Пока в `compat` есть `'mobx'`, плагин поддерживает старый синтаксис декораторов с `makeObservable(this)`. Перед отключением этого режима перейдите на [стандартные декораторы](stores.md#standard-decorators), например `@observable accessor`, или задайте аннотации явно.
- **Данные.** Перед глубоким преобразованием объектов и коллекций убедитесь, что в них нет циклических ссылок. Для сторонних объектов с такими ссылками или скрытыми полями используйте `observable.ref`. Функция `toJS` сохраняет обратные ссылки, которые вы добавили после преобразования.
- **Реакции.** По умолчанию реакции выполняются синхронно. xmob отслеживает поля, которые функция читает до первого `await`. После `await` обновляйте данные через [`runInAction`](api/run-in-action.md). При переборе коллекции реакция может подписаться на всю коллекцию.
- **Порядок обновлений.** Независимые реакции могут срабатывать в другом порядке. Если одна реакция вычисляет данные для другой, вынесите вычисление в [геттер](computed.md).
- **Обработка ошибок.** [`autorun` сообщает об ошибке функции в консоли](errors/12.md) и сохраняет подписку. Чтобы получить исходную ошибку в продакшене, передайте `onError`. Необработанная ошибка в `reaction` останавливает эту подписку.
- **Компоненты.** [Плагин xmob для Vite](vite.md) распознаёт синхронные функциональные компоненты React в файлах JSX и TSX. Для классовых компонентов и собственных фабрик проверьте интеграцию отдельно. В Solid [читайте наблюдаемые поля в реактивных выражениях](solid.md#keep-reads-inside-reactive-expressions).
- **Зависимости.** Убедитесь, что в продакшен-сборку не попали одновременно MobX и xmob. Они отслеживают изменения независимо. В сторонней библиотеке может остаться своя копия MobX или импорт из подкаталога, на который не действует `compat`. Проверьте также импорты из отдельных пакетов, например `mobx-view-model`.

### Если приложение и модули собираются отдельно {#upgrading-independent-bundles}

Текущая версия `@xmob/core` использует протокол графа зависимостей версии 5. Если приложение и [отдельно собранные модули](modules.md#independent-bundles) работают с общими данными или сервисами, обновите ядро в каждой сборке и разверните их вместе. У протокола версии 5 своя очередь реакций и свой контекст внедрения, изолированные от версии 4 и более ранних версий. При одной копии ядра менять настройки не требуется.

При поэтапном обновлении даже две версии ядра с протоколом 5 могут вызывать подписчиков в разном порядке. Это возможно, если одиночная запись обновляет общий `computed`, а при подключении нового источника обработчик меняет данные или запускает реакцию в старой сборке. Пока версии ядра различаются, оберните исходную запись в `transaction(() => source.set(value))`, чтобы отложить пересчёт.

Вызывайте `makeObservable` или `makeAutoObservable` до того, как запретите добавление свойств объекта. Для хранения метаданных xmob добавляет неперечислимое свойство с символьным ключом. Его возвращают `Reflect.ownKeys` и `Object.getOwnPropertySymbols`. Чтобы получить только перечислимые строковые ключи, используйте `Object.keys`. Проверить, какие поля отслеживает xmob, помогут [функции проверки](api/is-observable.md).

### Чем заменить refBox и старый API Signals {#migrating-from-signals}

Вместо `refBox(value)` напишите `observable.box(value, { deep: false })` и импортируйте `observable` из `@xmob/core`. Вызовы `.get()` и `.set(next)` останутся прежними. Если проект использует `@xmob/queries`, `@xmob/queries-api` или `@xmob/routing`, обновите их вместе с ядром.

::: details Если в коде есть импорты из @xmob/core/signals

Точку входа `@xmob/core/signals` удалили до версии 1.0. В таблице показано, чем заменить вызовы вроде `count()`. Общий граф и контекст внедрения тоже изменились. Пересоберите основное приложение и микрофронтенды вместе.

Для совместимости с библиотеками MobX плагин предоставляет доступ к символу `$mobx` и функциям `_getGlobalState` и `_isComputingDerivation` через импорт из `mobx`. В своём коде используйте [публичные функции проверки](api/is-observable.md).

| Прежний код                               | Эквивалент в ядре                                              |
| ----------------------------------------- | -------------------------------------------------------------- |
| `signal(value)` из `@xmob/core/signals`   | `observable.box(value, { deep: false })`                       |
| `count()`, `count.set(n)`                 | `count.get()`, `count.set(n)`                                  |
| `count.update(n => n + 1)`                | `runInAction(() => count.set(count.get() + 1))`                |
| `count.asReadonly()`                      | Передайте `count.get` как функцию только для чтения            |
| `computed(read, { equal })`               | `computed(read, { equals: equal })` и чтение через `.get()`    |
| `effect(cleanup => ...)`, `ref.destroy()` | `const stop = autorun(({ onCleanup }) => ...)`, затем `stop()` |
| `batch(fn)`                               | `transaction(fn)`                                              |

[Вычисляемое значение](computed.md) кеширует результат, пока есть подписчики, а также внутри действия или транзакции. Для собственного сравнения значений используйте `observable.box(value, { deep: false, equals })`. Параметры с обычным `AbortSignal` и примитивы Solid работают как раньше.

:::

## Перенос компонента с mobx-view-model {#replacing-a-view-model}

Если вы используете `mobx-view-model`, начните с переноса одного компонента. Если этой зависимости нет, [переходите к замене импортов](#finish-the-migration).

В React и Solid объявите компонент на уровне модуля через `component(Model, view)` из `@xmob/core`. Конструктор модели получает пропсы. Получить сервис через `inject.get` можно при инициализации поля или в конструкторе.

Регистрируйте локальные общие сервисы через `inject.scoped(Service, ...args)` в обычном классе модели. Для явной настройки области передайте `{ injector: root, providers: [Images] }` в [`component`](api/component.md#parameters-and-result). Третий аргумент также принимает [`fallback`](api/component.md#fallback).

Если в коде остался декоратор `@inject.model`, удалите его. Перенесите `injector` и `providers` в параметры `component` или `createModel`. Если сервис нужен только дочерним компонентам, зарегистрируйте его через `inject.provide(Service, ...args)`. В моделях, созданных через `inject`, `inject.factory` или `inject.lazy`, зарегистрируйте дополнительные токены в инжекторе самой модели до первого обращения к ним.

Если в проекте уже есть код на старой версии xmob, обновите `@xmob/core`, адаптер и плагин Vite вместе. Для поиска зарегистрированной зависимости замените `inject(Token)` на `inject.get(Token)` или `inject.optional(Token)`. Вместо `inject(DestroyRef)` используйте `inject.get(Injector)`.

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

При изменении `props.id` экземпляр `Avatar` сохраняется. Передайте начальное значение в конструктор сервиса через `inject.scoped(Service, props.id)`: следующие вызовы вернут тот же сервис. Чтобы читать актуальное значение, передайте сам объект props или функцию-геттер. Для пересоздания всей модели при изменении ID используйте `key` в React или keyed boundary в Solid. Для перезапуска работы с очисткой используйте [`autorun` с очисткой](reactions.md#restart-work-when-inputs-change). В [тесте `autorun`](../tests/solid-di.test.ts) проверяются отмена запроса и обработка запоздавшего ответа.

| Задача                                             | Как решить её в xmob                                                                      |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `withPropsViewModel` и входные данные              | `component(Model, view)` и `constructor(readonly props: Props)`                           |
| Дать дочерним компонентам доступ к модели родителя | Модель создаётся при монтировании. Чтобы её получить, вызовите `inject.get(ParentModel)`. |
| Дать одной ветке дерева общий сервис               | Вызовите `inject.scoped(Images)` в модели ближайшего общего родителя.                     |
| Использовать инжектор модуля                       | Передайте `{ injector: connection.injector }` в корневой `component` модуля.              |
| Один раз выполнить код в браузере                  | Добавьте в модель метод [`onMount(signal: AbortSignal)`](api/component.md#lifetime).      |
| `unmountSignal`                                    | `inject.get(Injector).signal`                                                             |
| Отменить операцию или остановить подписку          | Используйте `autorun(({ onCleanup }) => ...)`, `Injector.onDestroy` или `ngOnDestroy`.    |
| Найти дочерний компонент по ID для вызова метода   | Перенесите общее действие в сервис ближайшего общего родителя.                            |

При обновлении пропсов xmob меняет поля в том же объекте. Чтобы получить актуальный ID, читайте `this.props.id` в геттере, в `autorun` или в JSX. Если скопировать ID в отдельное поле в конструкторе, там останется начальное значение. xmob сохраняет ссылки на вложенные объекты и функции. Для локального состояния модели используйте отдельные наблюдаемые поля.

- **React и Solid.** Без `fallback` сервер вернёт полную разметку компонента. При `fallback: null` модель создаётся только в браузере. В React изменения пропсов применяются до отрисовки кадра.
- **Браузерные API.** В обоих фреймворках `xmob()` откладывает отдельные вызовы `fetch`, `setTimeout` и `setInterval` в конструкторах моделей до монтирования. Перенесите в [`onMount(signal)`](api/component.md#lifetime) запуск своих клиентов, операции из инициализаторов полей и вызовы, результат которых нужно сохранить. Чтобы повторять операцию при изменении пропса, используйте [`autorun` с `onCleanup`](reactions.md#restart-work-when-inputs-change).
- **Solid.** Инжектор модели создаётся у текущего владельца Solid. Дочерние элементы JSX вычисляются лениво, поэтому им доступна родительская модель. Чтобы при смене ID создавать модель заново, используйте `<Show keyed>` в Solid или `key` в React.
- **Общие сервисы.** Инжектор, переданный в `component` или `createModel`, принадлежит коду, который его создал. Вызовите `destroy()` при завершении работы приложения или запроса.

В [`FileList`](../examples/file-list.tsx) и [его моделях](../examples/review.ts) показано, как [предоставить общий сервис дочерним компонентам](scopes.md).

## Замена импортов MobX на xmob {#finish-the-migration}

В Solid функция `obs` устарела. Если вы подключили `xmob()`, уберите обёртку и [читайте поля прямо в JSX](solid.md#keep-reads-inside-reactive-expressions).

```diff
- import { obs } from 'mobx-solid';

  function Counter() {
-   const count = obs(() => store.count);
-   return <span>{count()}</span>;
+   return <span>{store.count}</span>;
  }
```

Замените остальные импорты из MobX на прямые импорты из xmob, включая типы и реэкспорты. Функции для работы с хранилищами импортируйте из `@xmob/core`.

```diff
- import { makeAutoObservable, reaction } from 'mobx';
+ import { makeAutoObservable, reaction } from '@xmob/core';

- import { observer } from 'mobx-react-lite';
+ import { observer } from '@xmob/react';
```

Ещё раз проверьте типы, запустите тесты и соберите приложение для продакшена. Перед удалением старых пакетов убедитесь, что зависимости их больше не импортируют и не требуют через `peerDependencies`.

Если одна из библиотек всё ещё импортирует `mobx`, оставьте для неё `xmob({ compat: ['mobx'] })`. После перехода последней зависимости уберите `compat`. Сам [`xmob()` оставьте рядом с плагином фреймворка](getting-started.md#add-xmob-to-an-existing-app).

## Миграция с помощью ИИ-агента {#migrate-with-an-ai-agent}

Если вы работаете с ИИ-агентом, у которого есть доступ к проекту, передайте ему этот промпт.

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
