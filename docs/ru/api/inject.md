# inject

Вызов `inject(Product, { id })` создаёт [отдельную модель](/ru/di.md#owned-models) товара. Чтобы получить общую корзину через `inject.get(Cart)`, зарегистрируйте `Cart` в модели страницы.

Когда текущий инжектор закрывается, xmob освобождает созданные через `inject` модели, останавливает их подписки и отменяет запросы.

## Варианты вызова inject {#models}

| Вызов                                         | Результат                                                 |
| --------------------------------------------- | --------------------------------------------------------- |
| `inject(Cart)`                                | Новый экземпляр модели `Cart` при каждом вызове           |
| `inject(Product, { id })`                     | Новый экземпляр `Product` даже при том же `id`            |
| `inject.singleton(Session)`                   | Один экземпляр `Session` на корневой инжектор             |
| `inject.scoped(Cart)`                         | Один экземпляр `Cart` на текущий инжектор                 |
| `inject.provide(Cart)`                        | Регистрация локального провайдера без создания экземпляра |
| `inject.factory(Product)`                     | Синхронная фабрика новых экземпляров `Product`            |
| `inject.lazy(() => import('./product-form'))` | Асинхронная фабрика новых экземпляров `ProductForm`       |
| `inject.get(token, options?)`                 | Значение ближайшего провайдера для `token`                |
| `inject.optional(token, options?)`            | Результат `get` или `null`, если провайдер не найден      |
| `inject.token<string>('API_URL')`             | Новый ключ для значения типа `string`                     |
| `inject.token.shared<string>(id)`             | Общий ключ для одинакового `id` в разных сборках          |

## Ленивая загрузка модели {#lazy}

Фабрика `createForm` загружает модуль при первом вызове. Два одновременных вызова используют один импорт и создают две модели `ProductForm` с разными черновиками `draft`.

<<< ../../../examples/models/product-page.ts

Благодаря `using` функция `openForm` освобождает форму при выходе. С `return await form.open()` она дождётся закрытия диалога. Без `await` функция вернёт промис и сразу освободит форму.

После ошибки импорта следующий вызов фабрики повторит попытку. Если инжектор закрылся во время загрузки, ожидающие вызовы завершатся с ошибкой `AbortError`. xmob не вызовет конструктор формы.

Для именованного экспорта используйте `inject.lazy(() => import('./product-form').then(m => m.ProductForm))`.

::: details Код `ProductForm` и `showDialog`

<<< ../../../examples/models/product-form.ts

<<< ../../../examples/models/dialog.ts

:::

## Регистрация локального сервиса {#model}

Модель — обычный класс. Вызовите `inject.scoped`, чтобы зарегистрировать и получить сервис в текущем инжекторе.

```ts
import { inject } from '@xmob/core';

class Cart {}

class Page {
  cart = inject.scoped(Cart);
}
```

При инициализации поля каждый экземпляр `Page` получает свой `Cart`. Вложенные компоненты могут получить тот же экземпляр через `inject.get(Cart)`. Если провайдер уже зарегистрирован в текущем инжекторе, он имеет приоритет.

Если сервис нужен только вложенным компонентам, вызовите `inject.provide(Class, ...args)` в конструкторе родителя. Инжектор создаст сервис, когда один из потомков впервые запросит его.

```ts
import { inject } from '@xmob/core';

class TodoStore {
  constructor(readonly listId: number) {}
}

class TodoAppVM {
  constructor(props: { listId: number }) {
    inject.provide(TodoStore, props.listId);
  }
}

class TodoListVM {
  store = inject.get(TodoStore);
}
```

При первом вызове `inject.get(TodoStore)` инжектор передаст в конструктор хранилища значение `props.listId`, которое получил при регистрации. Метод `inject.provide` возвращает `void`. Если в этом инжекторе уже есть провайдер, например подмена для теста, он останется в силе. Инжектор освободит сервис при закрытии.

При явной настройке области зависимостей передайте [`injector` и `providers`](/ru/models.md#component-options) в параметры `component` или `createModel`. Локальные провайдеры регистрируются до инициализации полей и вызова конструктора модели.

У моделей, созданных через `inject`, `inject.factory` или `inject.lazy`, родителем остаётся текущий или захваченный инжектор. В собственном инжекторе модели можно зарегистрировать сервис через `inject.scoped` или другие токены через `inject.get(Injector).provide([...])` до первого обращения к ним.

## Поиск провайдера {#lookup}

Поскольку `page` переопределяет `Locale`, вызов `inject.get(Locale)` возвращает `'fr'`. С параметром `skipSelf: true` поиск начинается с родителя, и вы получаете `'en'`.

```ts
import { createInjector, inject } from '@xmob/core';

const Locale = inject.token<string>('locale');
const root = createInjector([{ provide: Locale, useValue: 'en' }]);
const page = root.createChild([{ provide: Locale, useValue: 'fr' }]);

page.run(() => {
  console.log(inject.get(Locale)); // fr
  console.log(inject.get(Locale, { skipSelf: true })); // en
});
root.destroy();
```

## Параметры поиска {#parameters-and-return-value}

В качестве `Token<T>` используйте класс, типизированный токен или общий символ. По умолчанию `inject.get` возвращает `T`, а все три параметра `InjectOptions` равны `false`.

| Параметр   | Назначение                                                                  |
| ---------- | --------------------------------------------------------------------------- |
| `optional` | Если провайдера нет, метод возвращает `null`. Тип результата — `T \| null`. |
| `self`     | Проверяет только тот инжектор, с которого начался поиск.                    |
| `skipSelf` | Начинает поиск с родителя. Вместе с `self` проверяет только родителя.       |

Метод `inject.optional` принимает `self` и `skipSelf`. Если провайдера нет, метод возвращает `null` вместо [ошибки xmob 11](/ru/errors/11.md). Если провайдер явно вернул `undefined`, вы получите `undefined`.

Параметр `optional` не подавляет ошибки провайдера. При отсутствии контекста ([xmob 8](/ru/errors/8.md)) или циклической зависимости ([xmob 10](/ru/errors/10.md)) xmob выбрасывает исключение.

## inject.token и Injectable {#injectiontoken-and-injectable}

Объявите ключ один раз на уровне модуля. Для `inject.token` не нужен активный инжектор. Два вызова с одинаковым именем создадут разные ключи.

```ts
import { component, inject } from '@xmob/core';

export const API_URL = inject.token<string>('API_URL');

class Client {
  url = inject.get(API_URL);
}

class Page {
  client = inject(Client);
}

export const View = component(Page, (page) => page.client.url, {
  providers: [{ provide: API_URL, useValue: '/api' }],
});
```

В примере `Page` передаёт клиенту адрес `'/api'`. Можно задать адрес по умолчанию через `inject.token('API_URL', { factory: () => '/api' })`. TypeScript выведет тип `string`. Если нет другого провайдера, корневой инжектор вызовет фабрику при первом обращении и сохранит результат.

- При одинаковом `id` вызов `inject.token.shared<T>(id)` вернёт [один и тот же символ в независимых сборках](/ru/modules.md#independent-bundles).
- С `@Injectable({ providedIn: 'root' })` каждый корневой инжектор создаёт свой экземпляр класса при первом обращении. Локальный провайдер имеет приоритет.

## Где можно вызвать inject {#injection-context}

Импортируйте `inject` из `@xmob/core` или `@xmob/core/di`.

[Текущий инжектор](create-injector.md) доступен только во время синхронного вызова. Чтобы создавать модели по клику или после `await`, сохраните фабрику `inject.factory` или `inject.lazy` в поле модели. Типы аргументов и результата TypeScript выведет из конструктора.

Если позже понадобится уже зарегистрированный сервис, сохраните сам инжектор и вызовите `injector.get(token)`, пока он активен.

Во [вложенном JSX-компоненте](/ru/models.md#inject-a-parent-model) получайте зависимости при рендеринге. В обычном TypeScript вызовите `injector.run(fn)` или `runInInjectionContext(injector, fn)`. Обе функции делают инжектор текущим на время вызова `fn` и восстанавливают прежний контекст при выходе. Если текущего инжектора нет, `getCurrentInjector()` возвращает `undefined`.

## Требования к классам {#class-requirements}

- Для `inject(Class, ...args)` подойдёт обычный класс. Экземпляр должен позволять добавление свойства `Symbol.dispose` для `using`. У каждого экземпляра свой [дочерний инжектор и подписки](/ru/di.md#owned-models).
- В `inject.scoped(Class, ...args)` и `inject.provide(Class, ...args)` TypeScript проверяет аргументы по конструктору класса. Инжектор использует их только при первой регистрации. Повторные вызовы `inject.scoped(Product, { id })` в одном инжекторе вернут тот же экземпляр даже с другим `id`. Вложенные модели получат его через `inject.get(Product)`.
- Для `inject.singleton(Class)` нужен класс без обязательных аргументов. При [SSR](/ru/ssr.md#per-request-state) создавайте отдельный корневой инжектор для каждого запроса.
