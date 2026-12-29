# inject

За [моделі, створені через `inject`](/uk/di.md#owned-models), відповідає поточний інжектор. Під час знищення він звільняє ці екземпляри, їхні підписки й запити.

## Варіанти виклику inject {#models}

| Виклик                                        | Результат                                               |
| --------------------------------------------- | ------------------------------------------------------- |
| `inject(Cart)`                                | Новий екземпляр моделі `Cart` під час кожного виклику   |
| `inject(Product, { id })`                     | Новий екземпляр `Product` навіть за однакового `id`     |
| `inject.singleton(Session)`                   | Один екземпляр `Session` на кореневий інжектор          |
| `inject.scoped(Cart)`                         | Один екземпляр `Cart` на поточний інжектор              |
| `inject.factory(Product)`                     | Синхронна фабрика нових екземплярів `Product`           |
| `inject.lazy(() => import('./product-form'))` | Асинхронна фабрика нових екземплярів `ProductForm`      |
| `inject.get(token, options?)`                 | Значення найближчого провайдера для `token`             |
| `inject.optional(token, options?)`            | Результат `get` або `null`, якщо провайдера не знайдено |

## Ліниве завантаження моделі {#lazy}

Перший виклик фабрики завантажує модуль. Паралельні виклики використовують один імпорт, але кожен отримує окремий екземпляр `ProductForm`.

<<< ../../../examples/models/product-page.ts

З `return await` конструкція `using` звільнить екземпляр після завершення `form.open()`. Без `await` очищення відбудеться одразу під час повернення промісу.

Після помилки імпорту наступний виклик повторить спробу. Якщо знищити інжектор під час завантаження, виклики в очікуванні завершаться з `AbortError`. Конструктор не запуститься.

Для іменованого експорту використовуйте `inject.lazy(() => import('./product-form').then(m => m.ProductForm))`.

::: details Код `ProductForm` і `showDialog`

<<< ../../../examples/models/product-form.ts

<<< ../../../examples/models/dialog.ts

:::

## Пошук провайдера {#lookup}

Локальний провайдер має пріоритет над батьківським. З `skipSelf` пошук починається з батьківського інжектора.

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

## Де починається й закінчується пошук {#parameters-and-return-value}

Як `Token<T>` можна використати клас, типізований токен або спільний символ. За замовчуванням `inject.get` повертає значення типу `T`, а всі три прапорці в `InjectOptions` мають значення `false`.

| Параметр   | Дія                                                                                   |
| ---------- | ------------------------------------------------------------------------------------- |
| `optional` | Повертає `null`, якщо відповідного провайдера немає. Тип результату стає `T \| null`. |
| `self`     | Шукає лише в інжекторі, з якого почався пошук.                                        |
| `skipSelf` | Починає з батьківського інжектора. Якщо також вказано `self`, перевіряє лише його.    |

`inject.optional` також приймає `self` і `skipSelf`. Якщо провайдера немає, замість [помилки xmob 11](/uk/errors/11.md) ви отримаєте `null`. Явно задане значення `undefined` збережеться. Помилки провайдера, відсутність контексту ([xmob 8](/uk/errors/8.md)) і циклічні залежності ([xmob 10](/uk/errors/10.md)) і далі спричиняють виняток.

## InjectionToken та Injectable {#injectiontoken-and-injectable}

- `new InjectionToken<T>(description, { factory })` задає для типізованого токена значення за замовчуванням, яке кореневий інжектор створює під час першого звернення. Щоб зробити провайдер обов’язковим, пропустіть об’єкт параметрів із `factory`. Опис слугує підписом. Два різні токени можуть мати однаковий опис.
- За однаковим ідентифікатором `InjectionToken.shared<T>(id)` надає [незалежним збіркам спільний символ](/uk/modules.md#independent-bundles).
- `@Injectable({ providedIn: 'root' })` створює по одному екземпляру на кореневий інжектор під час першого звернення. Ближчий провайдер може його замінити.

## Коли можна викликати inject {#injection-context}

Імпортуйте `inject` з `@xmob/core` або `@xmob/core/di`.

[Поточний інжектор](create-injector.md) доступний лише під час синхронного виклику. Щоб створювати моделі після натискання кнопки або після `await`, збережіть фабрику `inject.factory` чи `inject.lazy` у полі або конструкторі. TypeScript виведе типи аргументів і результату з класу. Для відкладеного пошуку збережіть інжектор і викликайте `injector.get(token)`, поки він активний.

У [вкладеному JSX-компоненті](/uk/models.md#inject-a-parent-model) отримуйте залежності під час рендерингу. У звичайному TypeScript `injector.run(fn)` та `runInInjectionContext(injector, fn)` відновлюють попередній контекст після виходу з `fn`. Поза контекстом `getCurrentInjector()` поверне `undefined`.

## Вимоги до класів {#class-requirements}

- Для `inject(Class, ...args)` підійде звичайний клас. Екземпляр має дозволяти додавання неперелічуваної властивості `Symbol.dispose`. Кожен екземпляр має власні [провайдери та підписки](/uk/di.md#owned-models).
- Для `scoped` і `singleton` потрібен клас без обов’язкових аргументів. Якщо в обраному інжекторі вже є провайдер, він має пріоритет. Для [SSR](/uk/ssr.md#per-request-state) створюйте окремий кореневий інжектор для кожного запиту.
