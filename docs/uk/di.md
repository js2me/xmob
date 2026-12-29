# Впровадження залежностей {#dependency-injection}

Дві вкладки можуть показувати різні проєкти й водночас використовувати спільний сеанс користувача. Завдяки впровадженню залежностей (DI) кожній вкладці достатньо запитати назву проєкту й сеанс. **Інжектор** шукає їх, а **провайдер** указує, що повернути або як створити значення.

Реєструйте сервіс там, де закінчується час його роботи. Закриття вкладки не має завершувати сеанс користувача. Для [SSR](ssr.md#per-request-state) кожному запиту потрібен окремий кореневий інжектор.

```ts
import { createInjector, inject, InjectionToken, Injector } from '@xmob/core';

const Workspace = new InjectionToken<string>('workspace');

class Session {
  id = crypto.randomUUID();
}

class Tab {
  workspace = inject.get(Workspace);
  session = inject.singleton(Session);
  lifetime = inject.get(Injector);
}

const root = createInjector();
const tab = root.createChild([Tab, { provide: Workspace, useValue: 'project-a' }]);
const model = tab.get(Tab);

console.log(model.workspace, model.session === root.get(Session));
tab.destroy();
console.log(model.lifetime.signal.aborted);
root.destroy();
```

## Де реєструвати сервіс {#register-providers}

Щоб кожна [модель компонента](models.md#choose-a-factory-lifetime) мала власний сервіс, оголосіть `static providers = [Service]`. xmob реєструє ці провайдери до ініціалізації полів і виконання конструктора. Локальна реєстрація має пріоритет над батьківською.

`static providers` приймає такі самі записи, що й `createInjector()`. Параметр `providers` у `component()` і `createModel()` додає записи після статичних. Так у тесті можна замінити лише один сервіс.

| Реєстрація                                                         | Хто створює і звільняє значення                                                                                   |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `Service` або `{ provide: Api, useClass: Service }`                | Інжектор, який зареєстрував сервіс, створює один екземпляр під час першого звернення й звільняє під час знищення. |
| `{ provide: Api, useFactory: () => new Service() }`                | Той самий інжектор один раз синхронно викликає фабрику й керує результатом.                                       |
| `{ provide: Name, useValue: 'docs' }`                              | Ви передаєте значення й надалі відповідаєте за нього.                                                             |
| `{ provide: Alias, useExisting: Api }`                             | Обидва токени посилаються на той самий провайдер. Очищення виконується один раз.                                  |
| `new InjectionToken('id', { factory: () => crypto.randomUUID() })` | Корінь надає типове значення, якщо його не замінив ближчий провайдер.                                             |

## Окрема модель на кожен виклик {#owned-models}

Картки товарів на сторінці мають власні підписки й один кошик. Викличте `inject.scoped(Cart)` на сторінці. Якщо повторити цей виклик у кожній картці, покупки потраплять до різних кошиків.

```ts
import { inject } from '@xmob/core';

class Cart {
  items: number[] = [];
}

class Product {
  cart = inject.get(Cart);
  constructor(readonly props: { id: number }) {}
}

class ProductPage {
  cart = inject.scoped(Cart);
  first = inject(Product, { id: 1 });
  createProduct = inject.factory(Product);

  select(id: number) {
    return this.createProduct({ id });
  }
}
```

Фабрика запам’ятовує інжектор сторінки, тому картки можна додавати й після `await`. Кожна модель має власний дочірній інжектор для `static providers`. Коли сторінка закриється, xmob звільнить картки, їхні запити й підписки. Якщо модель потрібна лише для однієї операції, [скористайтеся `using`](api/inject.md#lazy).

## Як inject знаходить залежність {#resolve-dependencies}

У [вкладеному JSX-компоненті](models.md#inject-a-parent-model) викличте `inject.get(Token)` у тілі функції. Завдяки плагіну Vite пошук почнеться з найближчої моделі. Отриманий об’єкт використовуйте в обробниках подій і асинхронних функціях зворотного виклику.

У звичайному TypeScript викликайте `inject` під час ініціалізації полів моделі чи сервісу або скористайтеся `scope.run(() => inject.get(Token))`. Отримайте залежність до `await`. [Поточний інжектор](errors/8.md) доступний лише під час синхронного виклику. Щоб знайти залежність пізніше, збережіть `scope`, перевірте його сигнал і викличте `scope.get(Token)`.

Зазвичай пошук починається тут і йде вгору ланцюжком батьківських інжекторів. `self` перевіряє лише поточний інжектор, а `skipSelf` починає з батьківського. З `optional: true` ви отримаєте `null`, якщо [провайдера немає](errors/11.md). [Циклічна залежність](errors/10.md) усе одно спричинить виняток.

Додайте провайдери через `scope.provide([...])` до першого звернення. До цього моменту діє останній запис для токена. Спроба заміни пізніше спричинить [xmob 9](errors/9.md). Батьківський інжектор створює сервіси за власними провайдерами та провайдерами своїх предків. Реєстрацій дочірніх інжекторів він не бачить.

Імпортуйте функції DI та сховища за іменем із `@xmob/core`, щоб збирач міг вилучити невикористані експорти. Через `@xmob/core/di` доступні ті самі класи, токени й поточний інжектор.

### Як створити сервіс на основі пропса {#register-a-service-from-constructor-inputs}

Клієнт підключається до адреси, з якою відкрили панель. Подальші зміни пропса не вплинуть на наявне з’єднання.

```ts
import { inject, Injector } from '@xmob/core';

class Client {
  constructor(readonly url: string) {}
}

class Panel {
  readonly client: Client;

  constructor(readonly props: { url: string }) {
    inject
      .get(Injector)
      .provide([{ provide: Client, useFactory: () => new Client(this.props.url) }]);
    this.client = inject.get(Client);
  }
}
```

Якщо для нового URL потрібен новий клієнт, [отримайте фабрику через inject і викликайте її з гетера обчислюваної властивості](models.md#choose-a-factory-lifetime).

## Як працює destroy {#release-services}

Виклик `destroy()` активує сигнал скасування `Injector.signal`. Подальший пошук спричинить [xmob 7](errors/7.md). Дочірні інжектори завершують роботу до виклику функцій очищення батьківського. Функції виконуються у зворотному порядку, навіть якщо одна з них викине виняток. Сервіс, створений інжектором, може реалізувати `[Symbol.dispose]()` або `ngOnDestroy()`. Очищення синхронне, і `destroy()` можна безпечно викликати повторно.

Поточний інжектор також зупиняє [`autorun`, `reaction` і `when`](reactions.md). Їхні обробники можуть синхронно викликати `inject.get(token)` під час кожного запуску. Щоб вибрати інжектор, використайте `injector.run(() => autorun(...))`. З `{ manualCleanup: true }` функцію зупинки викликаєте ви. Якщо підписка може діяти довше за інжектор, отримайте залежності на початку.

## Як замінити годинник у тесті {#override-a-service-in-a-test}

Підмініть годинник у дочірньому інжекторі. Тоді час у тесті буде передбачуваним, а інші тести й далі зможуть користуватися `Date.now`.

```ts
import { createInjector, inject, InjectionToken } from '@xmob/core';

const Clock = new InjectionToken<() => number>('clock');
const root = createInjector([{ provide: Clock, useValue: Date.now }]);
const test = root.createChild([{ provide: Clock, useValue: () => 42 }]);

const timestamp = test.run(() => inject.get(Clock)());
console.log(timestamp); // 42
test.destroy();
root.destroy();
```

Два виклики `new InjectionToken('clock')` створюють різні ключі навіть з однаковими назвами. Усюди імпортуйте той самий токен або використайте [спільний токен](modules.md#independent-bundles) для незалежних збірок.
