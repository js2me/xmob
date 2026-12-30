---
title: Справочник API
description: Функции xmob по пакетам. Для каждой функции можно посмотреть параметры, тип результата и пример на TypeScript.
---

# Справочник API {#api-by-package}

## @xmob/core

| Функция                               | Что делает                                                                          |
| ------------------------------------- | ----------------------------------------------------------------------------------- |
| [`observable`](api/observable.md)     | Отслеживает изменения объекта, коллекции или отдельного значения.                   |
| [`computed`](api/computed.md)         | Вычисляет значение при чтении. Уведомляет подписчиков, если результат изменился.    |
| [`action`](api/action.md)             | Оборачивает функцию, чтобы реакции видели все её изменения сразу.                   |
| [`runInAction`](api/run-in-action.md) | Сразу выполняет действие, например после `await`.                                   |
| [`autorun`](api/autorun.md)           | Вызывает функцию сразу и при изменении полей, которые она прочитала.                |
| [`reaction`](api/reaction.md)         | Запускает эффект, когда меняется результат выражения.                               |
| [`when`](api/when.md)                 | Один раз дожидается выполнения условия. Можно передать функцию или получить промис. |

### Настройка хранилища {#stores-and-annotations}

- Вызовите [`makeAutoObservable`](api/make-auto-observable.md) в конструкторе, чтобы xmob сам определил наблюдаемые поля, вычисляемые геттеры, действия и генераторы `flow`.
- Если хотите выбрать поля и методы вручную, перечислите их в [`makeObservable`](api/make-observable.md). Добавить новые поля позже можно через [`extendObservable`](api/extend-observable.md).
- Если ключи объекта могут меняться, используйте [`observable.object`](api/observable.md#observable-object). Одно значение удобно хранить в [`observable.box`](api/observable-box.md) и обращаться к нему через `get` и `set`.
- Для каждого поля выберите способ отслеживания изменений — [`observable.deep`](api/observable.md#observable-deep), [`observable.ref`](api/observable.md#observable-ref), [`observable.shallow`](api/observable.md#observable-shallow) или [`observable.struct`](api/observable.md#observable-struct). Им соответствуют [декораторы](api/observable.md#excluded-fields-and-decorators) `observableDeep`, `observableRef`, `observableShallow` и `observableStruct`.
- Функцию сравнения можно взять из [`comparer`](api/comparer.md) или импортировать по имени — [`compareDefault`, `compareIdentity`, `compareShallow` или `compareStructural`](api/comparer.md#functions). Для сравнения результатов геттера по структуре есть [`computed.struct` и `computedStruct`](api/computed.md#computed-struct).

### Коллекции и снимки данных {#collections-and-snapshots}

- Для упорядоченного списка есть [`observable.array`](api/observable-array.md). Помимо обычных методов массива доступны `remove`, `replace` и `clear`.
- Если важны изменения по отдельным ключам, создайте `ObservableMap` через [`observable.map`](api/observable-map.md). Если важно наличие значения в множестве, создайте `ObservableSet` через [`observable.set`](api/observable-set.md).
- Функции [`keys`, `values` и `entries`](api/collection-helpers.md#keys-values-and-entries) возвращают массивы. Для поиска используйте [`get` и `has`](api/collection-helpers.md#get-and-has), для записи — [`set`](api/collection-helpers.md#set), для удаления — [`remove`](api/collection-helpers.md#remove).
- Чтобы получить снимок данных в виде обычных объектов и коллекций, вызовите [`toJS`](api/to-js.md).

### Асинхронные действия и группировка изменений {#async-work-and-batching}

- [`flow`](api/flow.md) выполняет каждый шаг генератора в отдельном действии и позволяет отменить операцию. [`flowResult`](api/flow.md#flowresult) подсказывает TypeScript тип промиса. [`isFlowCancellationError`](api/flow.md#cancellation) распознаёт ошибку отмены `FlowCancellationError`.
- Чтобы метод сохранил `this` при передаче в обработчик, используйте [`action.bound` или `actionBound`](api/action.md#action-bound). Для генераторов есть [`flow.bound` и `flowBound`](api/flow.md#flow-bound).
- [`transaction`](api/transaction.md) объединяет записи в группу и сохраняет отслеживание чтений. Чтобы прочитать значение без подписки, используйте [`untracked`](api/untracked.md).
- Через [`configure`](api/configure.md) можно включить предупреждения о записи вне действий в режиме разработки.

### Как проверить, за чем следит xmob {#inspect-a-value}

[`isObservable(value)`](api/is-observable.md) проверяет само значение. По примитиву нельзя определить, наблюдаемо ли поле, из которого его прочитали. Для проверки поля используйте [`isObservableProp(object, key)`](api/is-observable.md#properties).

| Что проверяем                            | Функции                                                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Объект, массив, Map или Set              | [`isObservableObject`, `isObservableArray`, `isObservableMap`, `isObservableSet`](api/is-observable.md#containers) |
| Контейнер `box` или вычисляемое значение | [`isBoxedObservable`, `isComputed`](api/is-observable.md#containers)                                               |
| Вычисляемый геттер                       | [`isComputedProp`](api/is-observable.md#properties)                                                                |
| Обёрнутая функция                        | [`isAction`, `isFlow`](api/is-observable.md#functions)                                                             |

### Как подключить внешний источник данных {#custom-tracking}

- Через [`createAtom` и `Atom`](api/create-atom.md) можно сообщать xmob об изменениях внешних данных. Если xmob уже следит за значением, получите его атом через [`getAtom`](api/create-atom.md#getatom).
- [`onBecomeObserved` и `onBecomeUnobserved`](api/create-atom.md#onbecomeobserved-and-onbecomeunobserved) позволяют подключиться к источнику при появлении первого подписчика и отключиться после ухода последнего.
- В собственном рендерере используйте [`Reaction`](api/reaction-class.md), чтобы выбирать, когда собирать зависимости и как планировать следующий рендеринг.

### Компоненты {#views}

[`component`](api/component.md) создаёт модель при каждом монтировании. [`observer`](api/observer.md) отслеживает чтение данных в React и возвращает исходную функцию в Solid. Для обоих импортов из `@xmob/core` подключите [`xmob()` в Vite](vite.md).

### Внедрение зависимостей {#dependency-injection}

- [`inject(Class, ...args)`](api/inject.md#models) создаёт новый экземпляр при каждом вызове. Для одного экземпляра на инжектор используйте `inject.scoped`, на корневой инжектор — `inject.singleton`.
- `inject.factory` сохраняет текущий инжектор для последующих вызовов. [`inject.lazy`](api/inject.md#lazy) также откладывает загрузку класса до первого вызова фабрики.
- Зарегистрируйте сервисы с помощью [`createInjector` и `Injector`](api/create-injector.md). Через [`inject.get(Injector)`](api/create-injector.md#lifetime) можно получить сигнал отмены и указать, что сделать при уничтожении инжектора.
- [`inject.get`](api/inject.md) возвращает значение ближайшего провайдера. Если провайдера нет, `inject.optional` вернёт `null`. Для создания токена и регистрации класса есть [`inject.token` и `Injectable`](api/inject.md#injectiontoken-and-injectable).
- [`getCurrentInjector` и `runInInjectionContext`](api/inject.md#injection-context) позволяют узнать текущий инжектор или выполнить функцию с другим инжектором. Всё для работы с DI также можно импортировать из `@xmob/core/di`.

### Типы TypeScript {#typescript-types}

Импортируйте типы из `@xmob/core` через `import type`. Ссылки ведут к описаниям функций, в которых эти типы встречаются.

- **Поля** · [`CreateObservableOptions`](api/observable.md#options) · [`AnnotationsMap`, `AnnotationMapEntry`](api/make-observable.md#annotations)
- **Контейнеры** · [`IObservableValue`](api/observable-box.md) · [`IObservableArray`](api/observable-array.md) · [`IObservableMapInitialValues`](api/observable-map.md) · [`IObservableSetInitialValues`](api/observable-set.md)
- **Вычисляемые значения** · [`IComputedValue`, `IWritableComputedValue`](api/computed.md#signatures-and-return-values) · [`IComputedValueOptions`](api/computed.md#options) · [`IEqualsComparer`](api/comparer.md#functions)
- **Эффекты** · [`IAutorunOptions`](api/autorun.md#options) · [`IReactionOptions`](api/reaction.md#options) · [`IWhenOptions`](api/when.md#options-and-cancellation) · [`CancellablePromise`](api/flow.md)
- **Отслеживание** · [`IReactionDisposer`, `IReactionContext`](api/autorun.md#callback-and-return-value) · [`IReactionPublic`](api/reaction.md#parameters-and-return-value) · [`IAtom`, `Lambda`](api/create-atom.md#iatom)
- **Представления** · [`ComponentOptions`, `ModelType`](api/component.md#parameters-and-result) · [`OnMount`](api/component.md#lifetime)
- **Внедрение зависимостей** · [`ModelDependencies`](api/inject.md#model) · [`Type`, `Provider`](api/create-injector.md#providers) · [`Token`, `InjectOptions`](api/inject.md#parameters-and-return-value)

## @xmob/core/model

Создайте модель через [`createModel`](api/create-model.md) для теста или собственного рендерера. В полученном `ModelScope` есть сама модель `model` и её `injector`. Передайте новые пропсы через `update` и вызовите `destroy` в конце работы.

## @xmob/core/modules

Через [`createModule`](api/create-module.md) приложение может загрузить плагин по требованию и отключить его позже. Загрузчик `ModuleLoader` возвращает `Module`. Функция `mount` этого модуля получает `ModuleContext`. Для отключения плагина сохраните `ModuleConnection`, который вернёт `connect`.

## @xmob/queries

- Для чтения данных из кеша используйте [`query`](api/query.md), для загрузки по страницам — [`infiniteQuery`](api/infinite-query.md), для записи и отслеживания её хода — [`mutation`](api/mutation.md).
- Создайте общий кеш через [`createQueryClient`](api/create-query-client.md) и зарегистрируйте клиент по токену `QUERY_CLIENT`. Свой клиент можно унаследовать от `BaseQueryClient`. Функция [`hashQueryKey`](api/create-query-client.md#hashquerykey) превращает ключ запроса в идентификатор записи кеша.

## @xmob/queries-api

- Отправляйте HTTP-запросы через [`Endpoint` и `HttpClient`](queries-api.md#use-the-generated-endpoints). Для своего транспорта укажите провайдер `HTTP_CLIENT`.
- У сгенерированного эндпоинта можно вызвать `request` напрямую или использовать [`toQuery`, `toMutation`](queries-api.md#reactive-reads-and-writes) и [`toInfiniteQuery`](queries-api.md#load-more-pages). Для обновления связанных данных есть `invalidateEndpoints`.
- Настройте и запустите генератор через [`defineConfig` и `generateApi`](queries-api.md#generator-options) из `@xmob/queries-api/cli`. Для тестов в `@xmob/queries-api/testing` есть [моки Vitest, перехват запросов и обработчики MSW](queries-api.md#test-endpoints).

## @xmob/routing

- Через [`createRouter`](api/create-router.md) можно описать типизированные пути, виртуальные маршруты и группы. Получить роутер в модели можно по токену `ROUTER`.
- Для выбора истории и блокировки переходов есть [`createBrowserHistory`, `createHashHistory`, `createMemoryHistory` и `blockHistoryWhile`](routing.md#choose-and-block-a-history).
- Читайте параметры URL через [`createQueryParams`](routing.md#work-with-query-parameters). Если нужна проверка значений, добавьте [схемы Zod](routing.md#validate-query-parameters-with-zod).

## @xmob/vite-plugin

Добавьте [`xmob(options?)`](vite.md#options) в список плагинов Vite. Функция доступна по имени и по умолчанию. В `XmobOptions` можно выбрать фреймворк и настроить алиасы для совместимости.

## Адаптеры React и Solid {#react-and-solid-adapters}

- [`@xmob/react`](react.md#explicit-tracking) экспортирует `observer`, `Observer`, `useObserver`, `useLocalObservable`, `enableStaticRendering` и `isUsingStaticRendering`.
- [`@xmob/solid`](solid.md#keep-reads-inside-reactive-expressions) экспортирует `enableObservableTracking` и `disableObservableTracking`. Функция `obs` устарела.

## @xmob/core/mobx

[Алиас для совместимости с MobX](migration.md#mobx-imports) загружает отсюда функции хранилища и хуки интеграции. В новом коде приложения импортируйте функции из `@xmob/core`.

## @xmob/core/cli

Команда `xmob` устанавливается вместе с `@xmob/core`. Запустите её из каталога, в котором хотите создать файлы.

```sh
pnpm exec xmob generate component UserCard
pnpm exec xmob generate model Session
pnpm exec xmob generate --help
```

- `component UserCard` создаёт [компонент для React или Solid](models.md) в `user-card/index.tsx` и класс `UserCardVM` в `user-card/model/vm.ts`. Пропсы можно добавить в тип `UserCardProps` в файле `vm.ts`.
- `model Session` создаёт отдельный класс `Session` в `session/model.ts`. Зависимости класса можно настроить через [`@inject.model()`](api/inject.md#model).

Обе команды принимают имена в PascalCase и kebab-case и сохраняют существующие файлы. Для генерации клиента по OpenAPI используйте [`xmob generate api`](queries-api.md#install-and-generate).

Чтобы добавить свой генератор, укажите его описание и путь к модулю в `commands.generate`. Из модуля экспортируйте асинхронную функцию `run({ cwd, args })`.

Для Node доступны `runCli`, `commands`, `CommandRegistry`, `CommandHandler` и `CommandContext`.
