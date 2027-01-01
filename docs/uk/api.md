---
title: API
description: Знайдіть функцію xmob за пакетом, перевірте її аргументи й тип результату та спробуйте приклад на TypeScript.
---

# API {#api-by-package}

## @xmob/core

| Функція                               | Коли використовувати                                                                    |
| ------------------------------------- | --------------------------------------------------------------------------------------- |
| [`observable`](api/observable.md)     | Відстежувати зміни об’єкта, колекції або окремого значення.                             |
| [`computed`](api/computed.md)         | Обчислювати значення за потреби й сповіщати підписників лише про зміну результату.      |
| [`action`](api/action.md)             | Обгорнути функцію, щоб реакції бачили всі її зміни разом.                               |
| [`runInAction`](api/run-in-action.md) | Виконати кілька змін разом одразу, наприклад після `await`.                             |
| [`autorun`](api/autorun.md)           | Виконати функцію зараз і повторювати після змін прочитаних нею спостережуваних значень. |
| [`reaction`](api/reaction.md)         | Стежити за одним виразом і запускати ефект, коли зміниться результат.                   |
| [`when`](api/when.md)                 | Один раз дочекатися виконання умови через обробник або проміс.                          |

### Налаштування сховища {#stores-and-annotations}

- Викличте [`makeAutoObservable`](api/make-auto-observable.md) у конструкторі для автоматичного визначення спостережуваних полів, обчислюваних гетерів, дій і flow.
- Щоб явно налаштувати окремі поля й методи, перелічіть їх у [`makeObservable`](api/make-observable.md). Нові поля можна додати пізніше через [`extendObservable`](api/extend-observable.md).
- Якщо ви додаєте й видаляєте ключі об’єкта, використовуйте [`observable.object`](api/observable.md#observable-object). Для окремого значення створіть [`observable.box`](api/observable-box.md). Метод `get()` повертає поточне значення, а `set(value)` задає нове.
- Для кожного поля виберіть спосіб відстеження через [`observable.deep`](api/observable.md#observable-deep), [`observable.ref`](api/observable.md#observable-ref), [`observable.shallow`](api/observable.md#observable-shallow) чи [`observable.struct`](api/observable.md#observable-struct). Відповідні [назви декораторів](api/observable.md#excluded-fields-and-decorators) — `observableDeep`, `observableRef`, `observableShallow` та `observableStruct`.
- Виберіть перевірку рівності з [`comparer`](api/comparer.md) або імпортуйте [`compareDefault`, `compareIdentity`, `compareShallow` чи `compareStructural`](api/comparer.md#functions) напряму. Для структурного порівняння результатів гетера використайте [`computed.struct` або `computedStruct`](api/computed.md#computed-struct).

### Колекції та знімки даних {#collections-and-snapshots}

- Зберігайте впорядковані елементи в [`observable.array`](api/observable-array.md). До стандартних методів масиву додаються `remove`, `replace` та `clear`.
- Стежте за окремими ключами `ObservableMap` через [`observable.map`](api/observable-map.md). Щоб відстежувати належність значення до `ObservableSet`, використайте [`observable.set`](api/observable-set.md).
- [`keys`, `values` та `entries`](api/collection-helpers.md#keys-values-and-entries) повертають масиви. Знаходьте елементи за допомогою [`get` і `has`](api/collection-helpers.md#get-and-has), змінюйте через [`set`](api/collection-helpers.md#set) та видаляйте через [`remove`](api/collection-helpers.md#remove).
- Створіть знімок спостережуваних даних через [`toJS`](api/to-js.md), щоб отримати звичайні об’єкти й колекції.

### Асинхронні дії та групування змін {#async-work-and-batching}

- [`flow`](api/flow.md) виконує кожен крок генератора як дію й дає змогу скасувати операцію. [`flowResult`](api/flow.md#flowresult) повідомляє TypeScript тип промісу. [`isFlowCancellationError`](api/flow.md#cancellation) перевіряє, чи це `FlowCancellationError`.
- Щоб зберегти `this` під час передачі методу як обробника, використайте [`action.bound` чи `actionBound`](api/action.md#action-bound) та [`flow.bound` чи `flowBound`](api/flow.md#flow-bound).
- Групуйте записи через [`transaction`](api/transaction.md) зі збереженням відстеження читань. Читання, які не мають входити в підписку, обгорніть в [`untracked`](api/untracked.md).
- [`configure`](api/configure.md) допомагає знайти код, який змінює спостережувані значення напряму. Під час розробки задайте `enforceActions: 'observed'` для перевірки полів із підписниками або `'always'` для перевірки всіх спостережуваних полів.

### Як перевірити, що відстежує xmob {#inspect-a-value}

[`isObservable(value)`](api/is-observable.md) перевіряє саме значення. Наприклад, якщо `store.count` містить число, `isObservable(store.count)` поверне `false`. Щоб з’ясувати, чи відстежує xmob поле `count`, викличте [`isObservableProp(store, 'count')`](api/is-observable.md#properties).

| Що перевірити                            | Функції                                                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Об’єкт, масив, Map або Set               | [`isObservableObject`, `isObservableArray`, `isObservableMap`, `isObservableSet`](api/is-observable.md#containers) |
| Контейнер `box` або обчислюване значення | [`isBoxedObservable`, `isComputed`](api/is-observable.md#containers)                                               |
| Обчислюваний гетер                       | [`isComputedProp`](api/is-observable.md#properties)                                                                |
| Обгорнута функція                        | [`isAction`, `isFlow`](api/is-observable.md#functions)                                                             |

### Відстеження зовнішнього джерела {#custom-tracking}

- Через [`createAtom` й `Atom`](api/create-atom.md) повідомляйте xmob про зміни зовнішніх даних. Для значення, яке xmob уже відстежує, використайте [`getAtom`](api/create-atom.md#getatom).
- З [`onBecomeObserved` та `onBecomeUnobserved`](api/create-atom.md#onbecomeobserved-and-onbecomeunobserved) можна почати стежити за джерелом із появою першого підписника й припинити після відписки останнього.
- У власному рендерері за допомогою [`Reaction`](api/reaction-class.md) вирішуйте, коли відстежувати читання та як планувати наступний рендеринг.

### Компоненти {#views}

[`component`](api/component.md) створює модель під час кожного монтування. [`observer`](api/observer.md) відстежує читання в React, а в Solid повертає початкову функцію. Якщо імпортуєте будь-яку з них із `@xmob/core`, додайте [`xmob()` до Vite](vite.md).

Метод моделі [`onMount(signal)`](api/component.md#lifetime) запускається під час монтування компонента в браузері. Поверніть із нього функцію, яка під час демонтування зупинить таймер або закриє з’єднання.

### Впровадження залежностей {#dependency-injection}

- [`inject(Class, ...args)`](api/inject.md#models) створює новий екземпляр під час кожного виклику. Для одного екземпляра на поточний інжектор використовуйте `inject.scoped(Class)`, на кореневий інжектор — `inject.singleton(Class)`.
- `inject.factory` зберігає поточний інжектор для подальших викликів. [`inject.lazy`](api/inject.md#lazy) також відкладає завантаження класу до першого виклику фабрики.
- Передайте список провайдерів у [`createInjector`](api/create-injector.md). У сервісі викличте [`inject.get(Injector)`](api/create-injector.md#lifetime), щоб отримати сигнал скасування `signal` або зареєструвати функцію очищення через `onDestroy`.
- [`inject.get`](api/inject.md) повертає значення найближчого провайдера. Якщо провайдера немає, `inject.optional` поверне `null`. Для створення токена та реєстрації класу є [`inject.token` і `Injectable`](api/inject.md#injectiontoken-and-injectable).
- Отримайте поточний інжектор або виконайте функцію з іншим через [`getCurrentInjector` та `runInInjectionContext`](api/inject.md#injection-context). Ті самі функції доступні з `@xmob/core/di`.

### Типи TypeScript {#typescript-types}

Імпортуйте ці типи з `@xmob/core` через `import type`. За посиланням можна побачити, як відповідна функція використовує тип.

- **Поля** · [`CreateObservableOptions`](api/observable.md#options) · [`AnnotationsMap`, `AnnotationMapEntry`](api/make-observable.md#annotations)
- **Контейнери** · [`IObservableValue`](api/observable-box.md) · [`IObservableArray`](api/observable-array.md) · [`IObservableMapInitialValues`](api/observable-map.md) · [`IObservableSetInitialValues`](api/observable-set.md)
- **Обчислювані значення** · [`IComputedValue`, `IWritableComputedValue`](api/computed.md#signatures-and-return-values) · [`IComputedValueOptions`](api/computed.md#options) · [`IEqualsComparer`](api/comparer.md#functions)
- **Ефекти** · [`IAutorunOptions`](api/autorun.md#options) · [`IReactionOptions`](api/reaction.md#options) · [`IWhenOptions`](api/when.md#options-and-cancellation) · [`CancellablePromise`](api/flow.md)
- **Відстеження** · [`IReactionDisposer`, `IReactionContext`](api/autorun.md#callback-and-return-value) · [`IReactionPublic`](api/reaction.md#parameters-and-return-value) · [`IAtom`, `Lambda`](api/create-atom.md#iatom)
- **Подання** · [`ComponentOptions`, `ModelType`](api/component.md#parameters-and-result) · [`OnMount`](api/component.md#lifetime)
- **Впровадження залежностей** · [`Type`, `Provider`](api/create-injector.md#providers) · [`Token`, `InjectOptions`](api/inject.md#parameters-and-return-value)

## @xmob/core/model

Щоб перевірити модель без JSX, викличте [`createModel`](api/create-model.md) у тесті або власному рендерері. Функція повертає об’єкт `ModelScope` з полями `model` та `injector`. Метод `update(props)` оновлює пропси, а `destroy()` у тесті імітує демонтування компонента.

## @xmob/core/modules

Використовуйте [`createModule`](api/create-module.md), щоб завантажувати модулі за потреби. Передайте в `connect` ідентифікатор модуля та функцію завантаження `ModuleLoader`. Після завантаження xmob викличе метод `mount` отриманого модуля `Module` і передасть йому `ModuleContext`. Щоб пізніше відключити модуль, збережіть об’єкт `ModuleConnection`, який повертає `connect`, і викличте його метод `disconnect()`.

## @xmob/queries

- Читайте кешовані дані через [`query`](api/query.md), завантажуйте сторінки по одній через [`infiniteQuery`](api/infinite-query.md) і стежте за перебігом запису через [`mutation`](api/mutation.md).
- Створіть спільний кеш через [`createQueryClient`](api/create-query-client.md) і зареєструйте клієнт за токеном `QUERY_CLIENT`. Для власної реалізації розширте `BaseQueryClient`. Функція [`hashQueryKey`](api/create-query-client.md#hashquerykey) перетворює ключ запиту на ідентифікатор кешу.

## @xmob/queries-api

- Надсилайте HTTP-запити через [`Endpoint` та `HttpClient`](queries-api.md#use-the-generated-endpoints). Зареєструйте власний транспорт за токеном `HTTP_CLIENT`.
- Викличте `request` безпосередньо на згенерованій кінцевій точці або перетворіть її через [`toQuery`, `toMutation`](queries-api.md#reactive-reads-and-writes) чи [`toInfiniteQuery`](queries-api.md#load-more-pages). Оновіть пов’язані дані за допомогою `invalidateEndpoints`.
- Налаштуйте й запустіть генератор через [`defineConfig` та `generateApi`](queries-api.md#generator-options) з `@xmob/queries-api/cli`. Для тестів імпортуйте [моки Vitest, засоби перехоплення запитів і обробники MSW](queries-api.md#test-endpoints) з `@xmob/queries-api/testing`.

## @xmob/routing

- Створіть роутер через [`createRouter`](api/create-router.md) або отримайте його в моделі через `inject.get(ROUTER)`. Потім опишіть типізовані шляхи, віртуальні маршрути й групи.
- Виберіть реалізацію історії або блокуйте переходи через [`createBrowserHistory`, `createHashHistory`, `createMemoryHistory` та `blockHistoryWhile`](routing.md#choose-and-block-a-history).
- Читайте параметри URL через [`createQueryParams`](routing.md#work-with-query-parameters). Для валідації додайте [схеми Zod](routing.md#validate-query-parameters-with-zod).

## @xmob/vite-plugin

Додайте [`xmob(options?)`](vite.md#options) до плагінів Vite. Пакет експортує функцію за іменем і за замовчуванням. У `XmobOptions` виберіть фреймворк або налаштуйте псевдоніми сумісності.

## Адаптери React і Solid {#react-and-solid-adapters}

- [`@xmob/react`](react.md#explicit-tracking) експортує `observer`, `Observer`, `useObserver`, `useLocalObservable`, `enableStaticRendering` та `isUsingStaticRendering`.
- [`@xmob/solid`](solid.md#keep-reads-inside-reactive-expressions) експортує `enableObservableTracking` та `disableObservableTracking`. Функція `obs` застаріла.

## @xmob/core/mobx

[Псевдонім сумісності з MobX](migration.md#mobx-imports) використовує цю точку входу для простору імен сховищ та інтеграційних хуків. У новому коді імпортуйте з `@xmob/core`.

## @xmob/core/cli

Команда `xmob` встановлюється разом із `@xmob/core`. Запустіть її з каталогу, у якому хочете створити файли.

```sh
pnpm exec xmob generate component UserCard
pnpm exec xmob generate model Session
pnpm exec xmob generate --help
```

- `component UserCard` створює [компонент для React або Solid](models.md) у `user-card/index.tsx` і клас `UserCardVM` у `user-card/model/vm.ts`. Пропси можна додати до типу `UserCardProps` у файлі `vm.ts`.
- `model Session` створює окремий клас `Session` у `session/model.ts`. За потреби додайте залежності через [`inject.scoped` або `inject.get`](api/inject.md#models).

Обидві команди приймають назви у форматах PascalCase і kebab-case та зберігають наявні файли. Щоб згенерувати клієнт за специфікацією OpenAPI, скористайтеся [`xmob generate api`](queries-api.md#install-and-generate).

Для нового генератора додайте опис і шлях модуля в `commands.generate`. Експортуйте з цього модуля асинхронний обробник `run({ cwd, args })`.

Точка входу для Node експортує `runCli`, `commands`, `CommandRegistry`, `CommandHandler` та `CommandContext`.
