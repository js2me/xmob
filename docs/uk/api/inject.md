# inject

За [моделі, створені через `inject`](/uk/di.md#owned-models), відповідає поточний інжектор. Під час знищення він звільняє ці екземпляри, їхні підписки й запити.

## Варіанти виклику inject {#models}

| Виклик                                        | Результат                                                 |
| --------------------------------------------- | --------------------------------------------------------- |
| `inject(Cart)`                                | Новий екземпляр моделі `Cart` під час кожного виклику     |
| `inject(Product, { id })`                     | Новий екземпляр `Product` навіть за однакового `id`       |
| `inject.singleton(Session)`                   | Один екземпляр `Session` на кореневий інжектор            |
| `inject.scoped(Cart)`                         | Один екземпляр `Cart` на поточний інжектор                |
| `inject.provide(Cart)`                        | Реєстрація локального провайдера без створення екземпляра |
| `inject.factory(Product)`                     | Синхронна фабрика нових екземплярів `Product`             |
| `inject.lazy(() => import('./product-form'))` | Асинхронна фабрика нових екземплярів `ProductForm`        |
| `inject.get(token, options?)`                 | Значення найближчого провайдера для `token`               |
| `inject.optional(token, options?)`            | Результат `get` або `null`, якщо провайдера не знайдено   |
| `inject.token<string>('API_URL')`             | Новий ключ для значення типу `string`                     |
| `inject.token.shared<string>(id)`             | Спільний ключ для однакового `id` у різних збірках        |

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

## Реєстрація локального сервісу {#model}

Модель — звичайний клас. Використовуйте `inject.scoped`, щоб зареєструвати й отримати сервіс у поточному інжекторі.

```ts
import { inject } from '@xmob/core';

class Cart {}

class Page {
  cart = inject.scoped(Cart);
}
```

Під час ініціалізації поля кожен екземпляр `Page` отримує власний `Cart`. Вкладені компоненти можуть отримати той самий екземпляр через `inject.get(Cart)`. Уже зареєстрований у поточному інжекторі провайдер має пріоритет.

Якщо сервіс потрібен лише вкладеним компонентам, викликайте `inject.provide(Class, ...args)` у конструкторі батьківської моделі замість збереження зайвого екземпляра.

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

Перший виклик `inject.get(TodoStore)` створить сховище із зареєстрованими аргументами. `inject.provide` повертає `void`; повторна реєстрація зберігає перший локальний провайдер, зокрема підміну в тестах. Як і з `inject.scoped`, за сервіс та його звільнення відповідає поточний інжектор.

Для явного налаштування області передайте [`injector` і `providers`](/uk/models.md#component-options) у параметрах `component` або `createModel`. Локальні провайдери реєструються до ініціалізації полів і виклику конструктора моделі.

У моделей, створених через `inject`, `inject.factory` або `inject.lazy`, батьківським залишається поточний або захоплений інжектор. У власному інжекторі моделі можна зареєструвати сервіс через `inject.scoped` або інші токени через `inject.get(Injector).provide([...])` до першого звернення.

## Пошук провайдера {#lookup}

Локальний провайдер має пріоритет над батьківським. З `skipSelf` пошук починається з батьківського інжектора.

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

## Де починається й закінчується пошук {#parameters-and-return-value}

Як `Token<T>` можна використати клас, типізований токен або спільний символ. За замовчуванням `inject.get` повертає значення типу `T`, а всі три прапорці в `InjectOptions` мають значення `false`.

| Параметр   | Дія                                                                                   |
| ---------- | ------------------------------------------------------------------------------------- |
| `optional` | Повертає `null`, якщо відповідного провайдера немає. Тип результату стає `T \| null`. |
| `self`     | Шукає лише в інжекторі, з якого почався пошук.                                        |
| `skipSelf` | Починає з батьківського інжектора. Якщо також вказано `self`, перевіряє лише його.    |

`inject.optional` також приймає `self` і `skipSelf`. Якщо провайдера немає, замість [помилки xmob 11](/uk/errors/11.md) ви отримаєте `null`. Явно задане значення `undefined` збережеться. Помилки провайдера, відсутність контексту ([xmob 8](/uk/errors/8.md)) і циклічні залежності ([xmob 10](/uk/errors/10.md)) і далі спричиняють виняток.

## inject.token та Injectable {#injectiontoken-and-injectable}

Оголосіть ключ один раз на рівні модуля. Для `inject.token` не потрібен активний інжектор. Два виклики з однаковою назвою створять різні ключі.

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

Якщо провайдера немає, можна задати значення за замовчуванням через `inject.token('API_URL', { factory: () => '/api' })`. TypeScript виведе тип `string`. Кожен кореневий інжектор викличе фабрику під час першого звернення й збереже результат.

- За однаковим ідентифікатором `inject.token.shared<T>(id)` надає [незалежним збіркам спільний символ](/uk/modules.md#independent-bundles).
- `@Injectable({ providedIn: 'root' })` створює по одному екземпляру на кореневий інжектор під час першого звернення. Ближчий провайдер може його замінити.

## Коли можна викликати inject {#injection-context}

Імпортуйте `inject` з `@xmob/core` або `@xmob/core/di`.

[Поточний інжектор](create-injector.md) доступний лише під час синхронного виклику. Щоб створювати моделі після натискання кнопки або після `await`, збережіть фабрику `inject.factory` чи `inject.lazy` у полі або конструкторі. TypeScript виведе типи аргументів і результату з класу. Для відкладеного пошуку збережіть інжектор і викликайте `injector.get(token)`, поки він активний.

У [вкладеному JSX-компоненті](/uk/models.md#inject-a-parent-model) отримуйте залежності під час рендерингу. У звичайному TypeScript `injector.run(fn)` та `runInInjectionContext(injector, fn)` відновлюють попередній контекст після виходу з `fn`. Поза контекстом `getCurrentInjector()` поверне `undefined`.

## Вимоги до класів {#class-requirements}

- Для `inject(Class, ...args)` підійде звичайний клас. Екземпляр має дозволяти додавання неперелічуваної властивості `Symbol.dispose`. Кожен екземпляр має власний [дочірній інжектор і підписки](/uk/di.md#owned-models).
- `inject.scoped(Class, ...args)` виводить типи аргументів із конструктора. Наприклад, `inject.scoped(Product, { id })` реєструє один екземпляр `Product` у поточному інжекторі. Аргументи використовуються лише під час реєстрації нового локального провайдера; наступні виклики повертають той самий екземпляр, а вже зареєстрований провайдер має пріоритет. Вкладені моделі можуть отримати цей екземпляр через `inject.get(Product)`.
- Для `inject.singleton(Class)` досі потрібен клас без обов’язкових аргументів. Для [SSR](/uk/ssr.md#per-request-state) створюйте окремий кореневий інжектор для кожного запиту.
