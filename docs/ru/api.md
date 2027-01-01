---
title: API
description: API пакетов xmob. Параметры функций, возвращаемые значения и примеры на TypeScript.
---

# API {#api-by-package}

## @xmob/core

| Функция                               | Что делает                                                                           |
| ------------------------------------- | ------------------------------------------------------------------------------------ |
| [`observable`](api/observable.md)     | Делает объект, коллекцию или отдельное значение наблюдаемым.                         |
| [`computed`](api/computed.md)         | Вычисляет значение при чтении. Уведомляет подписчиков, если результат изменился.     |
| [`action`](api/action.md)             | Возвращает функцию, которая объединяет изменения в одно действие при каждом вызове.  |
| [`runInAction`](api/run-in-action.md) | Сразу выполняет действие и возвращает его результат. Удобно после `await`.           |
| [`autorun`](api/autorun.md)           | Вызывает функцию сразу и при изменении полей, которые она прочитала.                 |
| [`reaction`](api/reaction.md)         | Запускает эффект, когда меняется результат выражения.                                |
| [`when`](api/when.md)                 | Когда условие впервые выполняется, вызывает переданную функцию или завершает промис. |

### Настройка хранилища {#stores-and-annotations}

- Вызовите [`makeAutoObservable`](api/make-auto-observable.md) в конструкторе, чтобы xmob сам определил наблюдаемые поля, вычисляемые геттеры, действия и генераторы `flow`.
- Если хотите выбрать поля и методы вручную, перечислите их в [`makeObservable`](api/make-observable.md). Добавить новые поля позже можно через [`extendObservable`](api/extend-observable.md).
- Если вы добавляете и удаляете ключи объекта, используйте [`observable.object`](api/observable.md#observable-object). Для отдельного значения создайте [`observable.box`](api/observable-box.md). Метод `get()` возвращает текущее значение, а `set(value)` задаёт новое.
- Для каждого поля можно выбрать, какие изменения отслеживать. Используйте аннотации [`observable.deep`](api/observable.md#observable-deep), [`observable.ref`](api/observable.md#observable-ref), [`observable.shallow`](api/observable.md#observable-shallow) или [`observable.struct`](api/observable.md#observable-struct). Им соответствуют [декораторы](api/observable.md#excluded-fields-and-decorators) `observableDeep`, `observableRef`, `observableShallow` и `observableStruct`.
- Выберите функцию сравнения из [`comparer`](api/comparer.md) или импортируйте её по имени [`compareDefault`, `compareIdentity`, `compareShallow` или `compareStructural`](api/comparer.md#functions). Чтобы сравнивать результаты геттера по структуре, используйте [`computed.struct` или `computedStruct`](api/computed.md#computed-struct).

### Коллекции и снимки данных {#collections-and-snapshots}

- Создайте список через [`observable.array`](api/observable-array.md). Помимо обычных методов массива доступны `remove`, `replace` и `clear`.
- Чтобы следить за значением по конкретному ключу, создайте `ObservableMap` через [`observable.map`](api/observable-map.md). Чтобы отслеживать, есть ли элемент в множестве, создайте `ObservableSet` через [`observable.set`](api/observable-set.md).
- Функции [`keys`, `values` и `entries`](api/collection-helpers.md#keys-values-and-entries) возвращают массивы. Для поиска используйте [`get` и `has`](api/collection-helpers.md#get-and-has), для записи — [`set`](api/collection-helpers.md#set), для удаления — [`remove`](api/collection-helpers.md#remove).
- Чтобы получить снимок данных в виде обычных объектов и коллекций, вызовите [`toJS`](api/to-js.md).

### Асинхронные действия и группировка изменений {#async-work-and-batching}

- [`flow`](api/flow.md) выполняет каждый шаг генератора как отдельное действие и позволяет отменить операцию. [`flowResult`](api/flow.md#flowresult) уточняет тип результата для TypeScript. [`isFlowCancellationError`](api/flow.md#cancellation) помогает отличить отмену операции от других ошибок.
- Чтобы метод сохранил `this` при передаче в обработчик, используйте [`action.bound` или `actionBound`](api/action.md#action-bound). Для генераторов есть [`flow.bound` и `flowBound`](api/flow.md#flow-bound).
- [`transaction`](api/transaction.md) откладывает запуск реакций до конца транзакции и сохраняет отслеживание зависимостей. Чтобы прочитать значение без подписки, используйте [`untracked`](api/untracked.md).
- [`configure`](api/configure.md) помогает найти код, который меняет наблюдаемые значения напрямую. В режиме разработки задайте `enforceActions: 'observed'` для проверки полей с подписчиками или `'always'` для проверки всех наблюдаемых полей.

### Как проверить, за чем следит xmob {#inspect-a-value}

[`isObservable(value)`](api/is-observable.md) проверяет само значение. Например, если `store.count` содержит число, `isObservable(store.count)` вернёт `false`. Чтобы выяснить, отслеживает ли xmob поле `count`, вызовите [`isObservableProp(store, 'count')`](api/is-observable.md#properties).

| Что проверяем                                | Функции                                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Объект, массив, Map или Set                  | [`isObservableObject`, `isObservableArray`, `isObservableMap`, `isObservableSet`](api/is-observable.md#containers) |
| Контейнер `box` или вычисляемое значение     | [`isBoxedObservable`, `isComputed`](api/is-observable.md#containers)                                               |
| Вычисляемый геттер                           | [`isComputedProp`](api/is-observable.md#properties)                                                                |
| Действие или функция, созданная через `flow` | [`isAction`, `isFlow`](api/is-observable.md#functions)                                                             |

### Как подключить внешний источник данных {#custom-tracking}

- Через [`createAtom` и `Atom`](api/create-atom.md) можно сообщать xmob об изменениях внешних данных. Если xmob уже следит за значением, получите его атом через [`getAtom`](api/create-atom.md#getatom).
- Используйте [`onBecomeObserved` и `onBecomeUnobserved`](api/create-atom.md#onbecomeobserved-and-onbecomeunobserved), чтобы подключиться к источнику при первой подписке и отключиться, когда подписчиков не останется.
- В собственном рендерере используйте [`Reaction`](api/reaction-class.md), чтобы выбирать, когда собирать зависимости и как планировать следующий рендеринг.

### Компоненты {#views}

[`component`](api/component.md) создаёт отдельную модель для каждого экземпляра компонента. В React [`observer`](api/observer.md) отслеживает поля, которые читает компонент. В Solid он возвращает исходную функцию. Если вы импортируете `component` или `observer` из `@xmob/core`, подключите [`xmob()` в Vite](vite.md).

Метод модели [`onMount(signal)`](api/component.md#lifetime) запускается при монтировании компонента в браузере. Верните из него функцию, чтобы при размонтировании остановить таймер или закрыть соединение.

### Внедрение зависимостей {#dependency-injection}

- [`inject(Class, ...args)`](api/inject.md#models) создаёт новый экземпляр при каждом вызове. Чтобы использовать один экземпляр в текущем инжекторе, вызовите `inject.scoped(Class)`. Для общего экземпляра в корневом инжекторе используйте `inject.singleton(Class)`.
- `inject.factory` сохраняет текущий инжектор для последующих вызовов. [`inject.lazy`](api/inject.md#lazy) также откладывает загрузку класса до первого вызова фабрики.
- Передайте список провайдеров в [`createInjector`](api/create-injector.md). В сервисе вызовите [`inject.get(Injector)`](api/create-injector.md#lifetime), чтобы получить сигнал отмены `signal` или зарегистрировать функцию очистки через `onDestroy`.
- [`inject.get`](api/inject.md) возвращает значение ближайшего провайдера. Если провайдера нет, `inject.optional` вернёт `null`. Для создания токена и регистрации класса есть [`inject.token` и `Injectable`](api/inject.md#injectiontoken-and-injectable).
- [`getCurrentInjector` и `runInInjectionContext`](api/inject.md#injection-context) позволяют узнать текущий инжектор или выполнить функцию с другим инжектором. API для внедрения зависимостей доступен также из `@xmob/core/di`.

### Типы TypeScript {#typescript-types}

Импортируйте типы из `@xmob/core` через `import type`. Ссылки ведут к описаниям функций, в которых эти типы встречаются.

- **Поля** · [`CreateObservableOptions`](api/observable.md#options) · [`AnnotationsMap`, `AnnotationMapEntry`](api/make-observable.md#annotations)
- **Контейнеры** · [`IObservableValue`](api/observable-box.md) · [`IObservableArray`](api/observable-array.md) · [`IObservableMapInitialValues`](api/observable-map.md) · [`IObservableSetInitialValues`](api/observable-set.md)
- **Вычисляемые значения** · [`IComputedValue`, `IWritableComputedValue`](api/computed.md#signatures-and-return-values) · [`IComputedValueOptions`](api/computed.md#options) · [`IEqualsComparer`](api/comparer.md#functions)
- **Эффекты** · [`IAutorunOptions`](api/autorun.md#options) · [`IReactionOptions`](api/reaction.md#options) · [`IWhenOptions`](api/when.md#options-and-cancellation) · [`CancellablePromise`](api/flow.md)
- **Отслеживание** · [`IReactionDisposer`, `IReactionContext`](api/autorun.md#callback-and-return-value) · [`IReactionPublic`](api/reaction.md#parameters-and-return-value) · [`IAtom`, `Lambda`](api/create-atom.md#iatom)
- **Представления** · [`ComponentOptions`, `ModelType`](api/component.md#parameters-and-result) · [`OnMount`](api/component.md#lifetime)
- **Внедрение зависимостей** · [`Type`, `Provider`](api/create-injector.md#providers) · [`Token`, `InjectOptions`](api/inject.md#parameters-and-return-value)

## @xmob/core/model

Чтобы проверить модель без JSX, вызовите [`createModel`](api/create-model.md) в тесте или собственном рендерере. Функция возвращает объект `ModelScope` с полями `model` и `injector`. Метод `update(props)` обновляет пропсы, а `destroy()` в тесте имитирует размонтирование компонента.

## @xmob/core/modules

Используйте [`createModule`](api/create-module.md), чтобы загружать модули по требованию. Передайте в `connect` идентификатор модуля и функцию загрузки `ModuleLoader`. Когда загрузка завершится, xmob вызовет метод `mount` полученного модуля `Module` и передаст ему `ModuleContext`. Чтобы позже отключить модуль, сохраните объект `ModuleConnection`, который возвращает `connect`, и вызовите у него `disconnect()`.

## @xmob/queries

- [`query`](api/query.md) загружает данные и кеширует ответ. [`infiniteQuery`](api/infinite-query.md) загружает данные по страницам. Через [`mutation`](api/mutation.md) можно отправить изменения на сервер и отслеживать результат.
- По умолчанию корневой инжектор создаёт клиент при первом обращении к `QUERY_CLIENT`. Если нужен отдельный кеш, создайте клиент через [`createQueryClient`](api/create-query-client.md) и зарегистрируйте его в дочернем инжекторе. Для собственной реализации клиента можно унаследовать класс от `BaseQueryClient`.
- [`hashQueryKey`](api/create-query-client.md#hashquerykey) превращает ключ запроса в идентификатор записи кеша.

## @xmob/queries-api

- Отправляйте HTTP-запросы через [`Endpoint` и `HttpClient`](queries-api.md#use-the-generated-endpoints). Чтобы подключить свой HTTP-клиент, зарегистрируйте его по токену `HTTP_CLIENT`.
- Для разового запроса вызовите `request` у сгенерированного эндпоинта. Для работы с кешем используйте [`toQuery`, `toMutation`](queries-api.md#reactive-reads-and-writes) и [`toInfiniteQuery`](queries-api.md#load-more-pages). Через `invalidateEndpoints` можно пометить связанные данные как устаревшие.
- Настройте и запустите генератор через [`defineConfig` и `generateApi`](queries-api.md#generator-options) из `@xmob/queries-api/cli`. Для тестов в `@xmob/queries-api/testing` есть [моки Vitest, перехват запросов и обработчики MSW](queries-api.md#test-endpoints).

## @xmob/routing

- Создайте роутер через [`createRouter`](api/create-router.md) или получите его в модели через `inject.get(ROUTER)`. Затем опишите типизированные пути, виртуальные маршруты и группы.
- Выберите [способ хранения истории переходов](routing.md#choose-and-block-a-history) с помощью `createBrowserHistory`, `createHashHistory` или `createMemoryHistory`. Для блокировки переходов используйте `blockHistoryWhile`.
- Читайте параметры URL через [`createQueryParams`](routing.md#work-with-query-parameters). Если нужна проверка значений, добавьте [схемы Zod](routing.md#validate-query-parameters-with-zod).

## @xmob/vite-plugin

Добавьте [`xmob(options?)`](vite.md#options) в список плагинов Vite. Пакет поддерживает именованный импорт `xmob` и импорт по умолчанию. В `XmobOptions` можно выбрать фреймворк и настроить перенаправление импортов MobX.

## Адаптеры React и Solid {#react-and-solid-adapters}

- [`@xmob/react`](react.md#explicit-tracking) экспортирует `observer`, `Observer`, `useObserver`, `useLocalObservable`, `enableStaticRendering` и `isUsingStaticRendering`.
- [`@xmob/solid`](solid.md#keep-reads-inside-reactive-expressions) экспортирует `enableObservableTracking` и `disableObservableTracking`. Функция `obs` устарела.

## @xmob/core/mobx

В [режиме совместимости с MobX](migration.md#mobx-imports) Vite загружает из этого пакета функции для работы с хранилищами и внутренние функции, нужные сторонним библиотекам. В новом коде импортируйте функции из `@xmob/core`.

## @xmob/core/cli

Команда `xmob` устанавливается вместе с `@xmob/core`. Запустите её из каталога, в котором хотите создать файлы.

```sh
pnpm exec xmob generate component UserCard
pnpm exec xmob generate model Session
pnpm exec xmob generate --help
```

- `component UserCard` создаёт [компонент для React или Solid](models.md) в `user-card/index.tsx` и класс `UserCardVM` в `user-card/model/vm.ts`. Пропсы можно добавить в тип `UserCardProps` в файле `vm.ts`.
- `model Session` создаёт отдельный класс `Session` в `session/model.ts`. При необходимости добавьте зависимости через [`inject.scoped` или `inject.get`](api/inject.md#models).

Обе команды принимают имена в PascalCase и kebab-case. Существующие файлы они не перезаписывают. Для генерации клиента по OpenAPI используйте [`xmob generate api`](queries-api.md#install-and-generate).

Чтобы добавить свой генератор, укажите его описание и путь к модулю в `commands.generate`. Из модуля экспортируйте асинхронную функцию `run({ cwd, args })`.

Для Node доступны `runCli`, `commands`, `CommandRegistry`, `CommandHandler` и `CommandContext`.
