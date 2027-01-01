# inject

Виклик `inject(Product, { id })` створює [окрему модель](/uk/di.md#owned-models) товару. Щоб отримати спільний кошик через `inject.get(Cart)`, зареєструйте `Cart` у моделі сторінки.

Коли поточний інжектор закривається, xmob звільняє створені через `inject` моделі, зупиняє їхні підписки й скасовує запити.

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

Фабрика `createForm` завантажує модуль під час першого виклику. Два одночасні виклики використовують один імпорт і створюють дві моделі `ProductForm` з різними чернетками `draft`.

<<< ../../../examples/models/product-page.ts

Завдяки `using` функція `openForm` звільняє форму під час виходу. З `return await form.open()` вона дочекається закриття діалогового вікна. Без `await` функція поверне проміс і одразу звільнить форму.

Після помилки імпорту наступний виклик фабрики повторить спробу. Якщо інжектор закрився під час завантаження, виклики, які чекають на результат, завершаться з помилкою `AbortError`. xmob не викличе конструктор форми.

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

Якщо сервіс потрібен лише вкладеним компонентам, викличте `inject.provide(Class, ...args)` у конструкторі батьківської моделі. Інжектор створить сервіс, коли хтось із нащадків уперше його запитає.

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

Під час першого виклику `inject.get(TodoStore)` інжектор передасть у конструктор сховища значення `props.listId`, отримане під час реєстрації. Метод `inject.provide` повертає `void`. Якщо в цьому інжекторі вже є провайдер, наприклад підміна для тесту, він залишиться чинним. Інжектор звільнить сервіс під час закриття.

Щоб явно налаштувати область залежностей, передайте [`injector` й `providers`](/uk/models.md#component-options) у параметри `component` або `createModel`. Реєстрація локальних провайдерів відбувається до ініціалізації полів і виклику конструктора моделі.

У моделей, створених через `inject`, `inject.factory` або `inject.lazy`, батьківським залишається поточний або захоплений інжектор. У власному інжекторі моделі можна зареєструвати сервіс через `inject.scoped` або інші токени через `inject.get(Injector).provide([...])` до першого звернення.

## Пошук провайдера {#lookup}

Оскільки `page` перевизначає `Locale`, виклик `inject.get(Locale)` повертає `'fr'`. З параметром `skipSelf: true` пошук починається з батьківського інжектора, і ви отримуєте `'en'`.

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

## Параметри пошуку {#parameters-and-return-value}

Як `Token<T>` використовуйте клас, типізований токен або спільний символ. За замовчуванням `inject.get` повертає `T`, а всі три параметри `InjectOptions` мають значення `false`.

| Параметр   | Призначення                                                                    |
| ---------- | ------------------------------------------------------------------------------ |
| `optional` | Якщо провайдера немає, метод повертає `null`. Тип результату — `T \| null`.    |
| `self`     | Перевіряє лише той інжектор, з якого почався пошук.                            |
| `skipSelf` | Починає пошук із батьківського інжектора. Разом із `self` перевіряє лише його. |

Метод `inject.optional` приймає `self` й `skipSelf`. Якщо провайдера немає, метод повертає `null` замість [помилки xmob 11](/uk/errors/11.md). Якщо провайдер явно повернув `undefined`, ви отримаєте `undefined`.

Параметр `optional` не пригнічує помилки провайдера. За відсутності контексту ([xmob 8](/uk/errors/8.md)) або за циклічної залежності ([xmob 10](/uk/errors/10.md)) xmob викидає виняток.

## inject.token та Injectable {#injectiontoken-and-injectable}

Оголосіть ключ один раз на рівні модуля. Для `inject.token` не потрібен активний інжектор. Два виклики з однаковим іменем створять різні ключі.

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

У прикладі `Page` передає клієнту адресу `'/api'`. Адресу за замовчуванням можна задати через `inject.token('API_URL', { factory: () => '/api' })`. TypeScript виведе тип `string`. Якщо іншого провайдера немає, кореневий інжектор викличе фабрику під час першого звернення й збереже результат.

- З однаковим `id` виклик `inject.token.shared<T>(id)` поверне [той самий символ у незалежних збірках](/uk/modules.md#independent-bundles).
- З `@Injectable({ providedIn: 'root' })` кожен кореневий інжектор створює власний екземпляр класу під час першого звернення. Локальний провайдер має пріоритет.

## Де можна викликати inject {#injection-context}

Імпортуйте `inject` з `@xmob/core` або `@xmob/core/di`.

[Поточний інжектор](create-injector.md) доступний лише під час синхронного виклику. Щоб створювати моделі після натискання кнопки або після `await`, збережіть фабрику `inject.factory` або `inject.lazy` в полі моделі. Типи аргументів і результату TypeScript виведе з конструктора.

Якщо згодом знадобиться вже зареєстрований сервіс, збережіть сам інжектор і викличте `injector.get(token)`, доки він активний.

У [вкладеному JSX-компоненті](/uk/models.md#inject-a-parent-model) отримуйте залежності під час рендерингу. У звичайному TypeScript викличте `injector.run(fn)` або `runInInjectionContext(injector, fn)`. Обидві функції роблять інжектор поточним на час виклику `fn` і відновлюють попередній контекст під час виходу. Якщо поточного інжектора немає, `getCurrentInjector()` повертає `undefined`.

## Вимоги до класів {#class-requirements}

- Для `inject(Class, ...args)` підходить звичайний клас. Екземпляр має дозволяти додавання властивості `Symbol.dispose` для `using`. Кожен екземпляр має власний [дочірній інжектор і підписки](/uk/di.md#owned-models).
- У `inject.scoped(Class, ...args)` й `inject.provide(Class, ...args)` TypeScript перевіряє аргументи за конструктором класу. Інжектор використовує їх лише під час першої реєстрації. Повторні виклики `inject.scoped(Product, { id })` в одному інжекторі повернуть той самий екземпляр навіть з іншим `id`. Вкладені моделі отримають його через `inject.get(Product)`.
- Для `inject.singleton(Class)` потрібен клас без обов’язкових аргументів. Під час [SSR](/uk/ssr.md#per-request-state) створюйте окремий кореневий інжектор для кожного запиту.
