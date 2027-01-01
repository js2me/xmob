# Внедрение зависимостей {#dependency-injection}

Чтобы компоненты использовали один сервис, зарегистрируйте его у общего родителя. Например, у вкладок может быть общий сеанс `Session`, а у каждой вкладки своё рабочее пространство `Workspace`.

**Инжектор** ищет сервис по **токену**. Таким ключом может быть сам класс или результат `inject.token`. **Провайдер** задаёт готовое значение или способ его создания. Дочерний инжектор сначала проверяет свои провайдеры, затем обращается к родителю.

В примере `root` — инжектор приложения, а `tab` — [дочерний инжектор](api/create-injector.md#injector-methods) вкладки. Вкладка получает название проекта из своего инжектора и общий сеанс из корневого.

```ts
import { createInjector, inject } from '@xmob/core';

const Workspace = inject.token<string>('workspace');

class Session {
  id = crypto.randomUUID();
}

class Tab {
  workspace = inject.get(Workspace);
  session = inject.singleton(Session);
}

const root = createInjector();
const tab = root.createChild([Tab, { provide: Workspace, useValue: 'project-a' }]);
const model = tab.get(Tab);

console.log(model.workspace); // project-a
tab.destroy();
console.log(tab.signal.aborted); // true
console.log(model.session === root.get(Session)); // true
root.destroy();
```

## Когда вызывать injector.destroy() {#release-services}

Метод [`destroy()`](api/create-injector.md#injector-methods) останавливает подписки инжектора и освобождает созданные им сервисы. В примере выше у приложения и вкладки разные инжекторы, поэтому мы закрываем их в разное время.

- Когда пользователь закрывает вкладку, вызовите `tab.destroy()`. Общий сеанс `Session` останется доступен другим вкладкам, потому что его создал `root`.
- Когда приложение завершает работу, вызовите `root.destroy()`. xmob закроет инжекторы всех оставшихся вкладок и освободит `Session`. При [серверном рендеринге](ssr.md#per-request-state) у каждого запроса свой `root`.

Если вы используете [`component`](api/component.md), xmob сам создаёт инжектор модели и закрывает его при размонтировании компонента. Для очистки ресурсов модели верните функцию из [`onMount`](api/component.md#lifetime).

Например, вкладка выводит в консоль имя выбранного файла. Чтобы подписка работала только до закрытия вкладки, создайте [`autorun`](api/autorun.md) внутри `tab.run(...)`.

```ts
import { autorun, createInjector, observable } from '@xmob/core';

const root = createInjector();
const tab = root.createChild();
const file = observable.box('index.ts');

tab.run(() => autorun(() => console.log(file.get()))); // index.ts
file.set('app.ts'); // app.ts
tab.destroy();
file.set('test.ts'); // В консоли нет новой строки.
root.destroy();
```

После `tab.destroy()` значение `file` изменится на `test.ts`, но `autorun` уже не запустится. Так же инжектор останавливает [`reaction` и `when`](reactions.md). Если вы указали [`manualCleanup: true`](api/autorun.md#options), вызовите функцию отписки самостоятельно.

Повторный вызов `tab.destroy()` ничего не меняет. Попытка получить сервис через `tab.get(...)` после закрытия вызовет [ошибку xmob 7](errors/7.md). В [API инжектора](api/create-injector.md#lifetime) описано, как отменять запросы и освобождать ресурсы сервисов.

## Где зарегистрировать сервис {#register-providers}

Чтобы у каждой [модели компонента](models.md#choose-a-factory-lifetime) был свой `Service`, вызовите `inject.scoped(Service)` при инициализации поля или в конструкторе. Он регистрирует и возвращает сервис из текущего инжектора, если в нём ещё нет провайдера. Вложенные модели получают тот же экземпляр через `inject.get(Service)`. Используйте `inject.provide(Service, ...args)` для ленивой регистрации, если сервис нужен только вложенным компонентам.

Для явной настройки области передайте `injector` и `providers` в параметрах `component` или `createModel`. В `providers` можно задать те же записи, что и в `createInjector()`: они регистрируются до инициализации модели. Для подмены зависимостей в тесте используйте параметры [`createModel`](api/create-model.md#parameters).

| Регистрация                                                  | Кто создаёт и освобождает значение                                                                          |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `Service` или `{ provide: Api, useClass: Service }`          | Инжектор создаёт экземпляр при первом обращении и освобождает его при закрытии.                             |
| `{ provide: Api, useFactory: () => new Service() }`          | Инжектор один раз синхронно вызывает фабрику, сохраняет результат и освобождает его при закрытии.           |
| `{ provide: Name, useValue: 'docs' }`                        | Инжектор возвращает готовое значение. За очистку отвечает тот, кто его передал.                             |
| `{ provide: Alias, useExisting: Api }`                       | По обоим токенам вы получаете один и тот же сервис. Инжектор освобождает его один раз.                      |
| `inject.token('id', { factory: () => crypto.randomUUID() })` | Корневой инжектор вызывает фабрику при первом обращении. В дочернем инжекторе можно задать другое значение. |

## Отдельная модель на каждый вызов {#owned-models}

Каждый вызов `inject(Product, { id })` создаёт новую модель товара, даже если `id` совпадает. Чтобы все товары использовали одну корзину, создайте её в `ProductPage` через `inject.scoped(Cart)`.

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

Во [вложенном JSX-компоненте](models.md#inject-a-parent-model) вызовите `inject.get(Token)` в теле функции. С плагином Vite xmob начнёт поиск с инжектора ближайшей модели. В обработчиках событий и асинхронных функциях используйте уже полученный объект.

В обычном TypeScript вызывайте `inject.get(Token)` при инициализации полей модели или сервиса. Выбрать инжектор явно можно через `scope.run(() => inject.get(Token))`.

[Текущий инжектор](errors/8.md) доступен только во время синхронного вызова. Получите зависимость до `await` или сохраните `scope`. После `await` проверьте `scope.signal.aborted` и, если инжектор ещё активен, вызовите `scope.get(Token)`.

По умолчанию xmob ищет провайдер от текущего инжектора до корневого. Провайдеры потомков в поиске не участвуют.

- С `{ self: true }` xmob проверяет только текущий инжектор.
- С `{ skipSelf: true }` поиск начинается с родителя.
- С `{ optional: true }` вы получите `null`, если [провайдера нет](errors/11.md). [Циклическая зависимость](errors/10.md) по-прежнему вызовет исключение.

Вызов `scope.provide([...])` добавляет провайдеры. До первого обращения к токену действует последний зарегистрированный провайдер. Попытка заменить его после получения значения вызывает [ошибку xmob 9](errors/9.md).

Импортируйте нужные функции по имени из `@xmob/core`, чтобы сборщик мог удалить неиспользуемый код. Из `@xmob/core/di` доступны те же классы, токены и текущий инжектор.

### Как передать пропс в сервис {#register-a-service-from-constructor-inputs}

Передайте аргументы конструктора сервиса в `inject.scoped`. В этом примере `Panel` создаёт клиент с адресом из `props.url`.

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

При изменении `props.url` инжектор продолжит возвращать тот же `Client`. Если для нового URL нужен другой клиент, [получите фабрику через `inject.get` и вызывайте её из вычисляемого геттера](models.md#choose-a-factory-lifetime).

## Подмена провайдера в тесте {#override-a-service-in-a-test}

Чтобы в тесте всегда получать одно и то же время, переопределите `Clock` в дочернем инжекторе. Менять `Date.now` для всего приложения не нужно.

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

Два вызова `inject.token('clock')` создают разные ключи. Импортируйте один экземпляр токена или используйте [`inject.token.shared` для независимых сборок](modules.md#independent-bundles).
