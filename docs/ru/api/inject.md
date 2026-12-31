# inject

За [модели, созданные через `inject`](/ru/di.md#owned-models), отвечает текущий инжектор. При уничтожении он освобождает эти экземпляры, их подписки и запросы.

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

Первый вызов фабрики загружает модуль. Параллельные вызовы используют один импорт, но каждый получает свой экземпляр `ProductForm`.

<<< ../../../examples/models/product-page.ts

С `return await` конструкция `using` освободит экземпляр после завершения `form.open()`. Без `await` очистка произойдёт сразу при возврате промиса.

После ошибки импорта следующий вызов повторит попытку. При уничтожении инжектора во время загрузки ожидающие вызовы завершатся с `AbortError`. Конструктор не запустится.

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

Если сервис нужен только вложенным компонентам, вызовите `inject.provide(Class, ...args)` в конструкторе родителя вместо сохранения лишнего экземпляра.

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

Первый вызов `inject.get(TodoStore)` создаст хранилище с зарегистрированными аргументами. `inject.provide` возвращает `void`; повторная регистрация сохраняет первый локальный провайдер, в том числе подмену в тестах. Как и с `inject.scoped`, за сервис и его освобождение отвечает текущий инжектор.

При явной настройке области зависимостей передайте [`injector` и `providers`](/ru/models.md#component-options) в параметры `component` или `createModel`. Локальные провайдеры регистрируются до инициализации полей и вызова конструктора модели.

У моделей, созданных через `inject`, `inject.factory` или `inject.lazy`, родителем остаётся текущий или захваченный инжектор. В собственном инжекторе модели можно зарегистрировать сервис через `inject.scoped` или другие токены через `inject.get(Injector).provide([...])` до первого обращения к ним.

## Поиск провайдера {#lookup}

Локальный провайдер имеет приоритет над родительским. С `skipSelf` поиск начинается с родительского инжектора.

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

Для `Token<T>` подойдёт класс, типизированный токен или общий символ. По умолчанию `inject.get` возвращает `T`, а все три параметра `InjectOptions` равны `false`.

| Параметр   | Назначение                                                                  |
| ---------- | --------------------------------------------------------------------------- |
| `optional` | Если провайдер не найден, вернётся `null`. Тип результата — `T \| null`.    |
| `self`     | Ограничивает поиск тем инжектором, с которого он начался.                   |
| `skipSelf` | Начинает поиск с родителя. Вместе с `self` проверяет только этого родителя. |

`inject.optional` также принимает `self` и `skipSelf`. Если провайдер не найден, вместо [ошибки xmob 11](/ru/errors/11.md) вы получите `null`. Явно заданное значение `undefined` сохранится. Ошибки провайдера, отсутствие контекста ([xmob 8](/ru/errors/8.md)) и циклы зависимостей ([xmob 10](/ru/errors/10.md)) по-прежнему приводят к исключению.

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

Если провайдера нет, можно задать значение по умолчанию через `inject.token('API_URL', { factory: () => '/api' })`. TypeScript выведет тип `string`. Каждый корневой инжектор вызовет фабрику при первом обращении и сохранит результат.

- При одинаковом `id` вызов `inject.token.shared<T>(id)` вернёт [один и тот же символ в независимых сборках](/ru/modules.md#independent-bundles).
- С `@Injectable({ providedIn: 'root' })` у каждого корневого инжектора при первом запросе появится свой экземпляр класса. Ближайший локальный провайдер может его переопределить.

## Где можно вызвать inject {#injection-context}

Импортируйте `inject` из `@xmob/core` или `@xmob/core/di`.

[Текущий инжектор](create-injector.md) доступен только во время синхронного вызова. Чтобы создавать модели по клику или после `await`, сохраните фабрику `inject.factory` или `inject.lazy` в поле или конструкторе. Типы аргументов и результата TypeScript определит по конструктору.

Если позже понадобится уже зарегистрированный сервис, сохраните сам инжектор и вызовите `injector.get(token)`, пока он активен.

Во [вложенном JSX-компоненте](/ru/models.md#inject-a-parent-model) получайте зависимости при рендеринге. В обычном TypeScript `injector.run(fn)` и `runInInjectionContext(injector, fn)` восстанавливают прежний контекст при выходе из `fn`. Вне контекста `getCurrentInjector()` вернёт `undefined`.

## Требования к классам {#class-requirements}

- Для `inject(Class, ...args)` подойдёт обычный класс. Экземпляр должен позволять добавление свойства `Symbol.dispose` для `using`. У каждого экземпляра свой [дочерний инжектор и подписки](/ru/di.md#owned-models).
- `inject.scoped(Class, ...args)` выводит типы аргументов из конструктора. Например, `inject.scoped(Product, { id })` регистрирует один экземпляр `Product` в текущем инжекторе. Аргументы используются только при регистрации нового локального провайдера; последующие вызовы возвращают тот же экземпляр, а ранее зарегистрированный провайдер имеет приоритет. Вложенные модели могут получить этот экземпляр через `inject.get(Product)`.
- Для `inject.singleton(Class)` по-прежнему нужен класс без обязательных аргументов. При [SSR](/ru/ssr.md#per-request-state) создавайте отдельный корневой инжектор для каждого запроса.
