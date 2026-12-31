# Впровадження залежностей {#dependency-injection}

**Інжектор** шукає залежності за токеном. **Провайдер** задає готове значення або спосіб його створення. Дочірній інжектор успадковує провайдери батьківського й може перевизначити їх локально.

`component` сам створює і знищує інжектор моделі. [`createInjector`](api/create-injector.md) дає змогу керувати часом життя залежностей вручну, наприклад у тесті.

Час життя екземпляра залежить від того, де зареєстровано клас. Після `tab.destroy()` екземпляр `Session` у кореневому інжекторі залишиться доступним. Для [SSR](ssr.md#per-request-state) створюйте окремий корінь на кожен запит.

```ts
import { createInjector, inject, Injector } from '@xmob/core';

const Workspace = inject.token<string>('workspace');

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

Щоб кожна [модель компонента](models.md#choose-a-factory-lifetime) мала власний `Service`, викличте `inject.scoped(Service)` під час ініціалізації поля або в конструкторі. Він реєструє й отримує сервіс у поточному інжекторі, якщо провайдера там ще немає. Вкладені моделі отримують той самий екземпляр через `inject.get(Service)`. Використовуйте `inject.provide(Service, ...args)` для лінивої реєстрації, якщо сервіс потрібен лише вкладеним компонентам.

Для явного налаштування області передайте `injector` і `providers` у параметрах `component` або `createModel`. `providers` приймає ті самі записи, що й `createInjector()`, і реєструє їх до ініціалізації моделі. Для підміни залежностей у тесті використовуйте параметри [`createModel`](api/create-model.md#parameters).

| Реєстрація                                                   | Хто створює і звільняє значення                                                                                   |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `Service` або `{ provide: Api, useClass: Service }`          | Інжектор, який зареєстрував сервіс, створює один екземпляр під час першого звернення й звільняє під час знищення. |
| `{ provide: Api, useFactory: () => new Service() }`          | Той самий інжектор один раз синхронно викликає фабрику й керує результатом.                                       |
| `{ provide: Name, useValue: 'docs' }`                        | Ви передаєте значення й надалі відповідаєте за нього.                                                             |
| `{ provide: Alias, useExisting: Api }`                       | Обидва токени посилаються на той самий провайдер. Очищення виконується один раз.                                  |
| `inject.token('id', { factory: () => crypto.randomUUID() })` | Корінь надає типове значення, якщо його не замінив ближчий провайдер.                                             |

## Окрема модель на кожен виклик {#owned-models}

Кожен екземпляр `Product` має власні підписки. Щоб усі екземпляри використовували один `Cart` з `ProductPage`, викличте в `Product` метод `inject.get(Cart)`. Виклик `inject.scoped(Cart)` у `Product` створить окремий `Cart` для кожного екземпляра.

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

Фабрика зберігає інжектор `ProductPage` і працює після `await`. Кожен екземпляр `Product` має власний дочірній інжектор. Коли батьківський інжектор знищується, xmob звільняє моделі, їхні запити й підписки. Для дострокового очищення використовуйте [`using`](api/inject.md#lazy).

## Як inject знаходить залежність {#resolve-dependencies}

У [вкладеному JSX-компоненті](models.md#inject-a-parent-model) викличте `inject.get(Token)` у тілі функції. Завдяки плагіну Vite пошук почнеться з найближчої моделі. Отриманий об’єкт використовуйте в обробниках подій і асинхронних функціях зворотного виклику.

У звичайному TypeScript викликайте `inject` під час ініціалізації полів моделі чи сервісу або скористайтеся `scope.run(() => inject.get(Token))`. Отримайте залежність до `await`. [Поточний інжектор](errors/8.md) доступний лише під час синхронного виклику. Щоб знайти залежність пізніше, збережіть `scope`, перевірте його сигнал і викличте `scope.get(Token)`.

Зазвичай пошук починається тут і йде вгору ланцюжком батьківських інжекторів. `self` перевіряє лише поточний інжектор, а `skipSelf` починає з батьківського. З `optional: true` ви отримаєте `null`, якщо [провайдера немає](errors/11.md). [Циклічна залежність](errors/10.md) усе одно спричинить виняток.

Додайте провайдери через `scope.provide([...])` до першого звернення. До цього моменту діє останній запис для токена. Спроба заміни пізніше спричинить [xmob 9](errors/9.md). Батьківський інжектор створює сервіси за власними провайдерами та провайдерами своїх предків. Реєстрацій дочірніх інжекторів він не бачить.

Імпортуйте функції DI та сховища за іменем із `@xmob/core`, щоб збирач міг вилучити невикористані експорти. Через `@xmob/core/di` доступні ті самі класи, токени й поточний інжектор.

### Як створити сервіс на основі пропса {#register-a-service-from-constructor-inputs}

Передайте аргументи конструктора безпосередньо в `inject.scoped`. Інжектор кешує перший екземпляр `Client`. Зміна `props.url` не призведе до створення нового екземпляра.

```ts
import { inject } from '@xmob/core';

class Client {
  constructor(readonly url: string) {}
}

class Panel {
  readonly client: Client;

  constructor(readonly props: { url: string }) {
    this.client = inject.scoped(Client, this.props.url);
  }
}
```

Якщо для нового URL потрібен новий клієнт, [отримайте фабрику через inject і викликайте її з гетера обчислюваної властивості](models.md#choose-a-factory-lifetime).

## Як працює destroy {#release-services}

Виклик `destroy()` активує сигнал скасування `Injector.signal`. Подальший пошук спричинить [xmob 7](errors/7.md). Дочірні інжектори завершують роботу до виклику функцій очищення батьківського. Функції виконуються у зворотному порядку, навіть якщо одна з них викине виняток. Сервіс, створений інжектором, може реалізувати `[Symbol.dispose]()` або `ngOnDestroy()`. Очищення синхронне, і `destroy()` можна безпечно викликати повторно.

Поточний інжектор також зупиняє [`autorun`, `reaction` і `when`](reactions.md). Їхні обробники можуть синхронно викликати `inject.get(token)` під час кожного запуску. Щоб вибрати інжектор, використайте `injector.run(() => autorun(...))`. З `{ manualCleanup: true }` функцію зупинки викликаєте ви. Якщо підписка може діяти довше за інжектор, отримайте залежності на початку.

## Заміна провайдера в тесті {#override-a-service-in-a-test}

Перевизначте `Clock` у дочірньому інжекторі, щоб ізолювати тест без глобальної заміни `Date.now`.

```ts
import { createInjector, inject } from '@xmob/core';

const Clock = inject.token<() => number>('clock');
const root = createInjector([{ provide: Clock, useValue: Date.now }]);
const test = root.createChild([{ provide: Clock, useValue: () => 42 }]);

const timestamp = test.run(() => inject.get(Clock)());
console.log(timestamp); // 42
test.destroy();
root.destroy();
```

Два виклики `inject.token('clock')` створюють різні ключі навіть з однаковими назвами. Усюди імпортуйте той самий токен або використайте [спільний токен](modules.md#independent-bundles) для незалежних збірок.
