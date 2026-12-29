# Внедрение зависимостей {#dependency-injection}

Две вкладки могут показывать разные проекты, хотя пользователь вошёл в систему один раз. При внедрении зависимостей (DI) вкладка запрашивает название проекта и сессию. Ищет их **инжектор**, а **провайдер** указывает, что вернуть или как создать нужный объект.

Создадим корневой инжектор для приложения и дочерний для вкладки. На сервере каждому запросу понадобится отдельный корень. В примере вкладка получит `project-a` у своего инжектора, а `Session` — у корневого.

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

## Где зарегистрировать сервис {#register-providers}

В консоли появится `project-a true`. Вызов `inject.singleton(Session)` регистрирует сессию в корневом инжекторе приложения. Когда вкладка закроется, сработает `model.lifetime.signal`. Сессия останется доступна в корне.

Если у каждой [модели компонента](models.md#choose-a-factory-lifetime) должен быть свой сервис, объявите в ней `static providers = [Service]`. xmob зарегистрирует провайдеры до инициализации полей и вызова конструктора. Локальная регистрация имеет приоритет перед родительской.

В `static providers` можно передать те же записи, что и в `createInjector()`. Провайдеры из параметра `providers` у `component()` и `createModel()` добавляются в конец списка. Так в тесте удобно заменить один сервис, оставив остальные как есть.

| Регистрация                                                        | Кто создаёт и освобождает значение                                                                                   |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `Service` или `{ provide: Api, useClass: Service }`                | Инжектор, где зарегистрирован класс, создаёт экземпляр при первом обращении и освобождает его при завершении работы. |
| `{ provide: Api, useFactory: () => new Service() }`                | Тот же инжектор один раз синхронно вызывает фабрику и отвечает за её результат.                                      |
| `{ provide: Name, useValue: 'docs' }`                              | За готовое значение отвечает тот, кто его передал.                                                                   |
| `{ provide: Alias, useExisting: Api }`                             | Оба токена указывают на один провайдер. Очистка выполняется один раз.                                                |
| `new InjectionToken('id', { factory: () => crypto.randomUUID() })` | По умолчанию за значение отвечает корневой инжектор. Ближайший провайдер может его переопределить.                   |

## Отдельная модель на каждый вызов {#owned-models}

Чтобы создать экземпляр сразу, вызовите `inject(Product, { id })`. Чтобы создавать модели позже, сохраните `inject.factory(Product)`. Фабрика запоминает инжектор страницы и работает после `await`. У каждого товара свои подписки и доступ к общей корзине страницы.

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

При закрытии страницы xmob освободит её модели, запросы и подписки. Чтобы завершить работу раньше, используйте `using product = this.createProduct({ id })`. Загрузку класса при первом вызове показывает [пример с ленивой формой](api/inject.md#lazy).

## Как inject ищет зависимость {#resolve-dependencies}

Во [вложенном JSX-компоненте](models.md#inject-a-parent-model) вызовите `inject.get(Token)` прямо в теле функции. Плагин Vite начнёт поиск с инжектора ближайшей модели. В обработчики событий и асинхронные колбэки передавайте уже полученный объект.

В обычном TypeScript вызывайте `inject` при инициализации полей модели или сервиса либо через `scope.run(() => inject.get(Token))`. Получите зависимость до `await`. [Текущий инжектор](errors/8.md) доступен только во время синхронного вызова. Для последующего поиска сохраните `scope`, проверьте его сигнал и вызовите `scope.get(Token)`.

Поиск идёт от текущего инжектора вверх по цепочке родителей. С параметром `self` поиск ограничен текущим инжектором, с `skipSelf` начинается с родителя. Если [провайдера нет](errors/11.md), `optional: true` позволит получить `null`. При [циклической зависимости](errors/10.md) исключение всё равно возникнет.

Дополнительные провайдеры можно зарегистрировать через `scope.provide([...])`. До первого обращения к токену действует последняя запись. Если заменить её позже, возникнет [ошибка xmob 9](errors/9.md). Родительский инжектор видит свои провайдеры и провайдеры предков. Регистрации дочерних инжекторов ему недоступны.

Импортируйте функции DI и хранилищ по имени из `@xmob/core`, чтобы сборщик мог убрать неиспользуемый код. Через `@xmob/core/di` доступны те же классы, токены и текущий инжектор.

### Как передать пропс в сервис {#register-a-service-from-constructor-inputs}

Панели нужен клиент с адресом из начальных пропсов. В конструкторе зарегистрируем фабрику, затем вызовем `inject.get(Client)`. До размонтирования панели клиент сохранит этот адрес.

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

Если при смене URL нужен новый клиент, [получите фабрику через `inject` и вызывайте её из вычисляемого геттера](models.md#choose-a-factory-lifetime).

## Что делает destroy {#release-services}

В начале `destroy()` срабатывает `Injector.signal`. При попытке получить сервис после этого возникнет [ошибка xmob 7](errors/7.md). Сначала завершают работу дочерние инжекторы, затем в обратном порядке вызываются обработчики родителя. Даже если один выбросит исключение, остальные выполнятся.

В сервисе, который создаёт инжектор, можно реализовать `[Symbol.dispose]()` или `ngOnDestroy()`. Очистка синхронная. Повторный вызов `destroy()` безопасен.

Текущий инжектор также останавливает [`autorun`, `reaction` и `when`](reactions.md). При каждом запуске в синхронной части колбэка можно вызвать `inject.get(token)`. Чтобы выбрать инжектор, используйте `injector.run(() => autorun(...))`. С `{ manualCleanup: true }` вам нужно самостоятельно вызвать функцию отписки. Если подписка может пережить инжектор, получите зависимости заранее.

## Как подменить часы в тесте {#override-a-service-in-a-test}

Тестируемому коду нужна функция, которая возвращает число. Зададим для неё типизированный токен `Clock`. В дочернем инжекторе функция будет всегда возвращать `42`, а остальное приложение продолжит пользоваться `Date.now`.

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

Два вызова `new InjectionToken('clock')` создадут разные ключи, хотя названия совпадают. Импортируйте один экземпляр токена во всех местах или используйте [общий токен для независимых сборок](modules.md#independent-bundles).
