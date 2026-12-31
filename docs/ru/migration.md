# Переход с MobX {#migrating-from-mobx}

В проекте на Vite можно проверить работу xmob, сохранив все импорты MobX. Сначала перенаправьте их через `compat`. Когда убедитесь, что приложение работает, [замените импорты в исходных файлах](#finish-the-migration).

[Скопировать промпт для переноса проекта с помощью ИИ](#migrate-with-an-ai-agent)

## Установка адаптера {#install-xmob}

Выберите вкладку своего фреймворка. Пока сохраните установленные пакеты MobX и плагин React или Solid. Они ещё понадобятся для проверки.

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

Откройте `vite.config.ts` и добавьте `xmob(...)` в список плагинов. Перечислите в `compat` пакеты, из которых ваше приложение импортирует код.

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

На этом шаге менять код компонентов и хранилищ не нужно. Vite перенаправит только те импорты, у которых имя пакета целиком совпадает с записью в `compat`. Вызов `xmob()` без параметров оставит все импорты MobX как есть.

| Исходный импорт   | Что загружает Vite |
| ----------------- | ------------------ |
| `mobx`            | `@xmob/core/mobx`  |
| `mobx-solid`      | `@xmob/solid`      |
| `mobx-react-lite` | `@xmob/react`      |

Оставьте `tsconfig.json` как есть. TypeScript пока проверяет код по типам установленных пакетов MobX. Проверка по типам xmob начнётся после замены импортов.

## Проверка приложения до замены импортов {#run-your-existing-application}

1. Перезапустите сервер разработки. Откройте страницу, которая читает данные из хранилища, измените одно поле и проверьте, что на странице появилось новое значение.
2. Запустите обычные тесты и соберите приложение для продакшена.
3. Если используете серверный рендеринг, откройте страницу по прямой ссылке. Проверьте, что после гидратации интерфейс реагирует на нажатия.

[Плагин Vite](vite.md#mobx-compatibility) перенаправляет импорты и в воркерах, и во вложенных зависимостях. Если в браузере всё работает, а на сервере или в тестах поведение отличается, проверьте отдельные конфигурации Vitest и SSR. Подключите в них те же настройки Vite.

## Что может потребовать доработки {#compatibility-boundary}

xmob поддерживает [часть API MobX](api.md). В первую очередь проверьте пакеты, которые вызывают внутренние функции MobX или проверяют экземпляры конкретных классов через `instanceof`.

- **Диагностика.** В режиме разработки через `configure` можно включить предупреждения о записях вне действий. Для `enforceActions` доступны `never` (по умолчанию), `observed` и `always`. Состояние приложения можно посмотреть в [xmob DevTools для Chrome](devtools.md). Для продакшена есть [справочник кодов ошибок](errors/index.md). Протокол MobX DevTools, `spy`, `intercept`, `observe` и глобальная настройка планировщика реакций не поддерживаются.
- **Хранилища.** Замените старые декораторы TypeScript стандартными, например `@observable accessor`, или задайте аннотации явно. Для глубокого преобразования объектов и коллекций нужны данные без циклических ссылок. Если сторонний объект содержит такие ссылки или скрытые поля, используйте `observable.ref`. Функция `toJS` сохранит обратные ссылки, добавленные после преобразования.
- **Реакции.** Реакции выполняются синхронно и отслеживают чтения до первого `await`. Последующие записи оберните в действие. Независимые реакции могут выполняться в другом порядке. Если от этого зависит результат, попробуйте выразить зависимость через [вычисляемый геттер](computed.md). При переборе коллекции реакция может подписаться на всю коллекцию.
- **Компоненты.** Плагин React распознаёт синхронные функциональные компоненты в JSX-файлах. Для классовых компонентов и собственных фабрик проверьте интеграцию отдельно. В Solid сохраняются привычные правила работы с владельцами и обновления отдельных выражений.
- **Зависимости.** Проверьте, не попали ли в продакшен-сборку обе библиотеки. MobX и xmob отслеживают изменения независимо. Зависимость может содержать свою копию MobX или обойти алиас импортом из подкаталога. У пакетов вроде `mobx-view-model` остаются собственные точки входа.

### Если приложение и модули собираются отдельно {#upgrading-independent-bundles}

Текущая версия `@xmob/core` использует протокол графа зависимостей версии 4. Если приложение и [отдельно собранные модули](modules.md#independent-bundles) работают с общими данными или сервисами, обновите ядро в каждой сборке и разверните их вместе. У версий протокола 3 и 4 разные очереди реакций и контексты внедрения. При одной копии ядра менять настройки не требуется.

Вызовите `makeObservable` или `makeAutoObservable`, пока в экземпляр можно добавлять свойства. Для метаданных xmob добавляет неперечислимое свойство с символьным ключом. Его видно в `Reflect.ownKeys` и `Object.getOwnPropertySymbols`. Для перебора перечислимых строковых полей используйте `Object.keys`, а для [проверки наблюдаемости](api/is-observable.md) — функции xmob.

### Чем заменить refBox и старый API Signals {#migrating-from-signals}

Вместо `refBox(value)` напишите `observable.box(value, { deep: false })` и импортируйте `observable` из `@xmob/core`. Вызовы `.get()` и `.set(next)` останутся прежними. Если проект использует `@xmob/queries`, `@xmob/queries-api` или `@xmob/routing`, обновите их вместе с ядром.

::: details Если в коде есть импорты из @xmob/core/signals

Точку входа `@xmob/core/signals` удалили до версии 1.0. В таблице показано, чем заменить вызовы вроде `count()`. Общий граф и контекст внедрения тоже изменились. Пересоберите основное приложение и микрофронтенды вместе.

Внутренние функции `$mobx`, `_getGlobalState` и `_isComputingDerivation` доступны только через алиас `mobx`. В своём коде используйте [публичные функции проверки](api/is-observable.md).

| Прежний код                               | Эквивалент в ядре                                                           |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| `signal(value)` из `@xmob/core/signals`   | `observable.box(value, { deep: false })`                                    |
| `count()`, `count.set(n)`                 | `count.get()`, `count.set(n)`                                               |
| `count.update(n => n + 1)`                | `runInAction(() => count.set(count.get() + 1))`                             |
| `count.asReadonly()`                      | Передайте `count.get` как функцию только для чтения                         |
| `computed(read, { equal })`               | `computed(read, { equals: equal })` и чтение через `.get()`                 |
| `effect(cleanup => ...)`, `ref.destroy()` | `autorun(({ onCleanup }) => ...)`, затем вызов возвращённой функции отписки |
| `batch(fn)`                               | `transaction(fn)`                                                           |

[Вычисляемое значение](computed.md) кеширует результат, пока есть подписчики, а также внутри действия или транзакции. Для собственного сравнения значений используйте `observable.box(value, { deep: false, equals })`. Параметры с обычным `AbortSignal` и примитивы Solid работают как раньше.

:::

## Перенос компонента с mobx-view-model {#replacing-a-view-model}

Если вы решили заменить `mobx-view-model` моделями xmob, начните с одного компонента. В остальных случаях [переходите к замене импортов](#finish-the-migration).

В React и Solid используйте `component(Model, view)` из `@xmob/core`. Объявите компонент на уровне модуля. Конструктор модели получит пропсы. Вызывать `inject` можно при инициализации поля или в конструкторе.

Регистрируйте локальные общие сервисы через `inject.scoped(Service, ...args)` в обычном классе модели. Для явной настройки области передайте `{ injector: root, providers: [Images] }` в [`component`](api/component.md#parameters-and-result). Третий аргумент также принимает [`fallback`](api/component.md#fallback).

При обновлении с версии, где был `@inject.model`, удалите декоратор: перенесите родительский инжектор и явно заданные провайдеры в параметры `component` или `createModel`, либо используйте `inject.scoped` для локальных сервисов-классов. В моделях, созданных через `inject`, `inject.factory` или `inject.lazy`, дополнительные токены регистрируйте в текущем инжекторе модели до первого обращения к ним. Используйте `inject.provide(Service, ...args)`, если сервис нужен только вложенным компонентам.

При обновлении xmob замените прежний поиск через `inject(Token)` на `inject.get(Token)` или `inject.optional(Token)`. Вместо `inject(DestroyRef)` используйте `inject.get(Injector)`. Обновите core, адаптер и плагин Vite вместе.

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
| Один раз выполнить код в браузере                  | Добавьте в модель метод `onMount(signal: AbortSignal)`.                                   |
| `unmountSignal`                                    | `inject.get(Injector).signal`                                                             |
| Отменить операцию или остановить подписку          | Используйте `autorun(({ onCleanup }) => ...)`, `Injector.onDestroy` или `ngOnDestroy`.    |
| Найти дочерний компонент по ID для вызова метода   | Перенесите общее действие в сервис ближайшего общего родителя.                            |

При обновлении пропсов xmob меняет поля в том же объекте. Читайте `this.props.id` в геттере, в `autorun` или в JSX, чтобы получить актуальный ID. Если скопировать его в поле в конструкторе, там останется начальное значение. Вложенные объекты и функции сохраняют исходные ссылки. Локальные изменения храните в отдельных наблюдаемых полях.

- **React и Solid.** Без `fallback` сервер вернёт полную разметку компонента. При `fallback: null` модель создаётся только в браузере. В React изменения пропсов применяются до отрисовки кадра.
- **Браузерные API.** В обоих фреймворках `xmob()` откладывает отдельные вызовы `fetch`, `setTimeout` и `setInterval` в конструкторах моделей до монтирования. Перенесите в [`onMount(signal)`](ssr.md#custom-startup-with-onmount) запуск своих клиентов, операции из инициализаторов полей и вызовы, результат которых нужно сохранить. Чтобы повторять операцию при изменении пропса, используйте [`autorun` с `onCleanup`](reactions.md#restart-work-when-inputs-change).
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

Замените остальные импорты из MobX на прямые импорты из xmob, включая типы и реэкспорты. Хранилища импортируйте из `@xmob/core`.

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
