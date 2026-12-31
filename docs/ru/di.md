# Внедрение зависимостей {#dependency-injection}

**Инжектор** ищет зависимости по токену. **Провайдер** задаёт готовое значение или способ его создания. Дочерний инжектор наследует провайдеры родителя и может переопределить их локально.

`component` сам создаёт и уничтожает инжектор модели. [`createInjector`](api/create-injector.md) нужен, когда вы хотите управлять временем жизни зависимостей вручную, например в тесте.

Время жизни экземпляра зависит от того, где зарегистрирован класс. После `tab.destroy()` экземпляр `Session` в корневом инжекторе останется доступен. При [SSR](ssr.md#per-request-state) создавайте отдельный корень для каждого запроса.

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

## Где зарегистрировать сервис {#register-providers}

Чтобы у каждой [модели компонента](models.md#choose-a-factory-lifetime) был свой `Service`, вызовите `inject.scoped(Service)` при инициализации поля или в конструкторе. Он регистрирует и возвращает сервис из текущего инжектора, если в нём ещё нет провайдера. Вложенные модели получают тот же экземпляр через `inject.get(Service)`. Используйте `inject.provide(Service, ...args)` для ленивой регистрации, если сервис нужен только вложенным компонентам.

Для явной настройки области передайте `injector` и `providers` в параметрах `component` или `createModel`. В `providers` можно задать те же записи, что и в `createInjector()`: они регистрируются до инициализации модели. Для подмены зависимостей в тесте используйте параметры [`createModel`](api/create-model.md#parameters).

| Регистрация                                                  | Кто создаёт и освобождает значение                                                                                   |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `Service` или `{ provide: Api, useClass: Service }`          | Инжектор, где зарегистрирован класс, создаёт экземпляр при первом обращении и освобождает его при завершении работы. |
| `{ provide: Api, useFactory: () => new Service() }`          | Тот же инжектор один раз синхронно вызывает фабрику и отвечает за её результат.                                      |
| `{ provide: Name, useValue: 'docs' }`                        | За готовое значение отвечает тот, кто его передал.                                                                   |
| `{ provide: Alias, useExisting: Api }`                       | Оба токена указывают на один провайдер. Очистка выполняется один раз.                                                |
| `inject.token('id', { factory: () => crypto.randomUUID() })` | По умолчанию за значение отвечает корневой инжектор. Ближайший провайдер может его переопределить.                   |

## Отдельная модель на каждый вызов {#owned-models}

У каждого экземпляра `Product` свои подписки. Внутри `Product` вызов `inject.get(Cart)` вернёт общий экземпляр `Cart` из `ProductPage`. С `inject.scoped(Cart)` у каждого `Product` будет свой `Cart`.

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

Фабрика сохраняет инжектор `ProductPage` и работает после `await`. У каждого экземпляра `Product` свой дочерний инжектор. При уничтожении родителя xmob освобождает модели, их запросы и подписки. Для досрочной очистки используйте [`using`](api/inject.md#lazy).

## Как inject ищет зависимость {#resolve-dependencies}

Во [вложенном JSX-компоненте](models.md#inject-a-parent-model) вызовите `inject.get(Token)` прямо в теле функции. Плагин Vite начнёт поиск с инжектора ближайшей модели. В обработчики событий и асинхронные колбэки передавайте уже полученный объект.

В обычном TypeScript вызывайте `inject` при инициализации полей модели или сервиса либо через `scope.run(() => inject.get(Token))`. Получите зависимость до `await`. [Текущий инжектор](errors/8.md) доступен только во время синхронного вызова. Для последующего поиска сохраните `scope`, проверьте его сигнал и вызовите `scope.get(Token)`.

Поиск идёт от текущего инжектора вверх по цепочке родителей. С параметром `self` поиск ограничен текущим инжектором, с `skipSelf` начинается с родителя. Если [провайдера нет](errors/11.md), `optional: true` позволит получить `null`. При [циклической зависимости](errors/10.md) исключение всё равно возникнет.

Дополнительные провайдеры можно зарегистрировать через `scope.provide([...])`. До первого обращения к токену действует последняя запись. Если заменить её позже, возникнет [ошибка xmob 9](errors/9.md). Родительский инжектор видит свои провайдеры и провайдеры предков. Регистрации дочерних инжекторов ему недоступны.

Импортируйте функции DI и хранилищ по имени из `@xmob/core`, чтобы сборщик мог убрать неиспользуемый код. Через `@xmob/core/di` доступны те же классы, токены и текущий инжектор.

### Как передать пропс в сервис {#register-a-service-from-constructor-inputs}

Передайте аргументы конструктора напрямую в `inject.scoped`. Инжектор кеширует первый экземпляр `Client`. Изменение `props.url` не приведёт к созданию нового экземпляра.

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

Если при смене URL нужен новый клиент, [получите фабрику через `inject` и вызывайте её из вычисляемого геттера](models.md#choose-a-factory-lifetime).

## Что делает destroy {#release-services}

В начале `destroy()` срабатывает `Injector.signal`. При попытке получить сервис после этого возникнет [ошибка xmob 7](errors/7.md). Сначала завершают работу дочерние инжекторы, затем в обратном порядке вызываются обработчики родителя. Даже если один выбросит исключение, остальные выполнятся.

В сервисе, который создаёт инжектор, можно реализовать `[Symbol.dispose]()` или `ngOnDestroy()`. Очистка синхронная. Повторный вызов `destroy()` безопасен.

Текущий инжектор также останавливает [`autorun`, `reaction` и `when`](reactions.md). При каждом запуске в синхронной части колбэка можно вызвать `inject.get(token)`. Чтобы выбрать инжектор, используйте `injector.run(() => autorun(...))`. С `{ manualCleanup: true }` вам нужно самостоятельно вызвать функцию отписки. Если подписка может пережить инжектор, получите зависимости заранее.

## Подмена провайдера в тесте {#override-a-service-in-a-test}

Переопределите `Clock` в дочернем инжекторе, чтобы изолировать тест без глобальной подмены `Date.now`.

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

Два вызова `inject.token('clock')` создадут разные ключи, хотя названия совпадают. Импортируйте один экземпляр токена во всех местах или используйте [общий токен для независимых сборок](modules.md#independent-bundles).
