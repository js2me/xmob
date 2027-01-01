# Впровадження залежностей {#dependency-injection}

Як надати кнопці «Додати в кошик» доступ до кошика каталогу, не передаючи його через пропси? Створіть кошик у моделі каталогу через [`inject.scoped(Cart)`](api/inject.md#model). Вкладений компонент `AddToCart` отримає той самий екземпляр через [`inject.get(Cart)`](models.md#inject-a-parent-model).

```tsx
import { component, inject, observable } from '@xmob/core';

class Cart {
  count = observable.box(0);
}

class CatalogModel {
  cart = inject.scoped(Cart);
}

function AddToCart() {
  const cart = inject.get(Cart);
  return <button onClick={() => cart.count.set(cart.count.get() + 1)}>Додати в кошик</button>;
}

export const Catalog = component(CatalogModel, (model) => (
  <section>
    <AddToCart />
    <output>У кошику: {model.cart.count.get()}</output>
  </section>
));
```

Додайте на сторінку два компоненти `<Catalog />`. Двічі натисніть кнопку в першому каталозі. Його лічильник покаже **У кошику: 2**, а в другому залишиться **У кошику: 0**. Кожен каталог має власний кошик.

## Як довго живе сервіс {#release-services}

Кошик живе стільки ж, скільки й каталог. Якщо ви використовуєте [`component`](api/component.md), xmob сам створює інжектор моделі під час монтування й закриває його під час демонтування. Викликати `destroy()` вручну не потрібно.

- Якщо прибрати лише кнопку `AddToCart`, лічильник і далі показуватиме два товари.
- Якщо демонтувати весь `Catalog`, xmob звільнить його модель і кошик. Під час наступного монтування лічильник знову покаже нуль.
- Щоб кошик зберігався під час переходу між сторінками, [зареєструйте його в спільному батьківському компоненті](scopes.md#project-state), який залишається на екрані.

За замовчуванням xmob сам зупиняє [`autorun`, `reaction` і `when`](reactions.md), створені в моделі. Якщо ви запускаєте таймер у [`onMount`](api/component.md#lifetime), поверніть із цього методу функцію, яка зупинить таймер. xmob викличе її під час демонтування.

## Де зареєструвати сервіс {#register-providers}

**Інжектор** шукає сервіс за ключем, який називають **токеном**. У прикладі з кошиком токеном слугує клас `Cart`. **Провайдер** визначає, як створити сервіс або яке готове значення повернути.

- Якщо сервіс потрібен батьківському компоненту та його нащадкам, викличте `inject.scoped(Service)` у моделі батьківського компонента. Саме так `CatalogModel` отримує кошик.
- Якщо сервіс потрібен лише нащадкам, викличте [`inject.provide(Service, ...args)`](api/inject.md#model) у конструкторі батьківської моделі. Інжектор створить сервіс, коли нащадок уперше звернеться до нього.
- Щоб використати наявний інжектор застосунку або підмінити сервіс у тесті, передайте [`injector` чи `providers`](models.md#component-options) у `component` або `createModel`. xmob зареєструє провайдери до ініціалізації полів моделі.

| Реєстрація                                                   | Хто створює та звільняє значення                                                                                  |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `Service` або `{ provide: Api, useClass: Service }`          | Інжектор створює екземпляр під час першого звернення й звільняє його під час закриття.                            |
| `{ provide: Api, useFactory: () => new Service() }`          | Інжектор один раз синхронно викликає фабрику, зберігає результат і звільняє його під час закриття.                |
| `{ provide: Name, useValue: 'docs' }`                        | Інжектор повертає готове значення. За очищення відповідає той, хто його передав.                                  |
| `{ provide: Alias, useExisting: Api }`                       | За обома токенами ви отримуєте той самий сервіс. Інжектор звільняє його один раз.                                 |
| `inject.token('id', { factory: () => crypto.randomUUID() })` | Кореневий інжектор викликає фабрику під час першого звернення. У дочірньому інжекторі можна задати інше значення. |

## Окрема модель для кожного виклику {#owned-models}

Кожен виклик `inject(Product, { id })` створює нову модель товару, навіть якщо `id` збігається. Щоб усі товари використовували один кошик, створіть його в `ProductPage` через `inject.scoped(Cart)`.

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

Фабрика зберігає інжектор `ProductPage` і працює після `await`. Кожен екземпляр `Product` має власний дочірній інжектор. Під час знищення батьківського інжектора xmob звільняє моделі, скасовує їхні запити й підписки. Для дострокового очищення використовуйте [`using`](api/inject.md#lazy).

## Як inject шукає залежність {#resolve-dependencies}

У [вкладеному JSX-компоненті](models.md#inject-a-parent-model) викличте `inject.get(Token)` у тілі функції. З плагіном Vite xmob почне пошук з інжектора найближчої моделі. В обробниках подій і асинхронних функціях використовуйте вже отриманий об’єкт.

У звичайному TypeScript викликайте `inject.get(Token)` під час ініціалізації полів моделі або сервісу. Вибрати інжектор явно можна через `scope.run(() => inject.get(Token))`.

[Поточний інжектор](errors/8.md) доступний лише під час синхронного виклику. Отримайте залежність до `await` або збережіть `scope`. Після `await` перевірте `scope.signal.aborted` і, якщо інжектор ще активний, викличте `scope.get(Token)`.

За замовчуванням xmob шукає провайдер від поточного інжектора до кореневого. Провайдери нащадків у пошуку не беруть участі.

- З `{ self: true }` xmob перевіряє лише поточний інжектор.
- З `{ skipSelf: true }` пошук починається з батьківського інжектора.
- З `{ optional: true }` ви отримаєте `null`, якщо [провайдера немає](errors/11.md). [Циклічна залежність](errors/10.md) і далі спричинятиме виняток.

Виклик `scope.provide([...])` додає провайдери. До першого звернення до токена діє останній зареєстрований провайдер. Спроба замінити його після отримання значення спричиняє [помилку xmob 9](errors/9.md).

Імпортуйте потрібні функції за іменем із `@xmob/core`, щоб збирач міг видалити невикористаний код. З `@xmob/core/di` доступні ті самі класи, токени й поточний інжектор.

### Як передати пропс у сервіс {#register-a-service-from-constructor-inputs}

Передайте аргументи конструктора сервісу в `inject.scoped`. У цьому прикладі `Panel` створює клієнт з адресою з `props.url`.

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

Якщо `props.url` зміниться, інжектор і далі повертатиме той самий `Client`. Якщо для нової URL-адреси потрібен інший клієнт, [отримайте фабрику через `inject.get` й викликайте її з обчислюваного гетера](models.md#choose-a-factory-lifetime).

## Підміна провайдера в тесті {#override-a-service-in-a-test}

Щоб у тесті завжди отримувати той самий час, перевизначте `Clock` у дочірньому інжекторі. У цьому прикладі немає компонента, тому тест сам створює кореневий інжектор через [`createInjector()`](api/create-injector.md).

```ts
import { createInjector, inject } from '@xmob/core';

const Clock = inject.token<() => number>('clock');
const root = createInjector([{ provide: Clock, useValue: Date.now }]);
const test = root.createChild([{ provide: Clock, useValue: () => 42 }]);

const timestamp = test.run(() => inject.get(Clock)());
console.log(timestamp); // 42
root.destroy();
```

Наприкінці тесту достатньо викликати [`root.destroy()`](api/create-injector.md#injector-methods). Разом із кореневим інжектором xmob закриє дочірній інжектор `test`.

Два виклики `inject.token('clock')` створюють різні ключі. Імпортуйте один екземпляр токена або використовуйте [`inject.token.shared` для незалежних збірок](modules.md#independent-bundles).
