# inject

За [модели, созданные через `inject`](/ru/di.md#owned-models), отвечает текущий инжектор. При уничтожении он освобождает эти экземпляры, их подписки и запросы.

## Варианты вызова inject {#models}

| Вызов                                         | Результат                                            |
| --------------------------------------------- | ---------------------------------------------------- |
| `inject(Cart)`                                | Новый экземпляр модели `Cart` при каждом вызове      |
| `inject(Product, { id })`                     | Новый экземпляр `Product` даже при том же `id`       |
| `inject.singleton(Session)`                   | Один экземпляр `Session` на корневой инжектор        |
| `inject.scoped(Cart)`                         | Один экземпляр `Cart` на текущий инжектор            |
| `inject.factory(Product)`                     | Синхронная фабрика новых экземпляров `Product`       |
| `inject.lazy(() => import('./product-form'))` | Асинхронная фабрика новых экземпляров `ProductForm`  |
| `inject.get(token, options?)`                 | Значение ближайшего провайдера для `token`           |
| `inject.optional(token, options?)`            | Результат `get` или `null`, если провайдер не найден |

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

## Поиск провайдера {#lookup}

Локальный провайдер имеет приоритет над родительским. С `skipSelf` поиск начинается с родительского инжектора.

```ts
import { createInjector, inject, InjectionToken } from '@xmob/core';

const Locale = new InjectionToken<string>('locale');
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

## InjectionToken и Injectable {#injectiontoken-and-injectable}

- `new InjectionToken<T>(description, { factory })` задаёт типизированный токен со значением по умолчанию. Корневой инжектор создаст его при первом запросе. Без второго аргумента понадобится провайдер. Два токена с одинаковым описанием остаются разными.
- `InjectionToken.shared<T>(id)` возвращает [общий символ для независимых сборок](/ru/modules.md#independent-bundles) с одним и тем же `id`.
- С `@Injectable({ providedIn: 'root' })` у каждого корневого инжектора при первом запросе появится свой экземпляр класса. Ближайший локальный провайдер может его переопределить.

## Где можно вызвать inject {#injection-context}

Импортируйте `inject` из `@xmob/core` или `@xmob/core/di`.

[Текущий инжектор](create-injector.md) доступен только во время синхронного вызова. Чтобы создавать модели по клику или после `await`, сохраните фабрику `inject.factory` или `inject.lazy` в поле или конструкторе. Типы аргументов и результата TypeScript определит по конструктору.

Если позже понадобится уже зарегистрированный сервис, сохраните сам инжектор и вызовите `injector.get(token)`, пока он активен.

Во [вложенном JSX-компоненте](/ru/models.md#inject-a-parent-model) получайте зависимости при рендеринге. В обычном TypeScript `injector.run(fn)` и `runInInjectionContext(injector, fn)` восстанавливают прежний контекст при выходе из `fn`. Вне контекста `getCurrentInjector()` вернёт `undefined`.

## Требования к классам {#class-requirements}

- Для `inject(Class, ...args)` подойдёт обычный класс. Экземпляр должен позволять добавление свойства `Symbol.dispose` для `using`. Каждый экземпляр получает собственный инжектор для `static providers`.
- Для `scoped` и `singleton` нужен класс без обязательных аргументов. Если в выбранном инжекторе уже есть провайдер, он имеет приоритет. При [SSR](/ru/ssr.md#per-request-state) создавайте отдельный корневой инжектор для каждого запроса.
