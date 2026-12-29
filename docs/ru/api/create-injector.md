# createInjector

`createInjector(providers?, parent?)` возвращает `Injector`. Без `parent` вы получите независимый корневой инжектор. Инжектор создаёт сервис при первом запросе и хранит его до своего уничтожения.

```ts
import { createInjector, Injector, inject } from '@xmob/core';

class Session {
  lifetime = inject.get(Injector);
}

const root = createInjector([Session]);
const tab = root.createChild();
const session = tab.get(Session);
console.log(session === root.get(Session)); // true

tab.destroy();
console.log(session.lifetime.destroyed); // false
root.destroy();
console.log(session.lifetime.destroyed); // true
```

## Как зарегистрировать сервис {#providers}

Передайте список `readonly Provider[]`. За созданный экземпляр отвечает инжектор, в котором зарегистрирован провайдер. Для того же `Token<T>` в дочернем инжекторе можно указать свой провайдер.

| Регистрация                                           | Результат                                                                               |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `Service` или `{ provide: Token, useClass: Service }` | Инжектор, где зарегистрирован класс `Type<T>`, вызывает его конструктор без аргументов. |
| `{ provide: Token, useFactory: fn }`                  | Инжектор вызывает `fn()` в своём контексте и кеширует результат.                        |
| `{ provide: Token, useValue: value }`                 | Инжектор возвращает готовое значение. Если нужна очистка, выполните её сами.            |
| `{ provide: Token, useExisting: Other }`              | По токенам `Token` и `Other` доступен один и тот же экземпляр.                          |

Завершите регистрацию до первого запроса по токену. Если попытаться заменить провайдер позже, возникнет ошибка [xmob 9](/ru/errors/9.md).

## Методы инжектора {#injector-methods}

- `get(token, options?)` ищет сервис. У него те же [параметры, что и у `inject.get`](inject.md#parameters-and-return-value).
- `run(fn)` делает инжектор текущим на время синхронного вызова `fn` и возвращает её результат.
- `provide(providers)` добавляет провайдеры в этот инжектор. `createChild(providers?)` создаёт дочерний инжектор со своими провайдерами.
- `destroy()` закрывает инжектор. Повторный вызов безопасен, но поиск сервиса после закрытия вызовет ошибку [xmob 7](/ru/errors/7.md). Метод `Symbol.dispose` тоже вызывает `destroy()`.

## signal · onDestroy {#lifetime}

Вызовите `inject.get(Injector)`, чтобы узнать, когда сервису пора завершить работу. В начале закрытия инжектора срабатывает `signal` типа `AbortSignal`, а `destroyed` становится `true`.

Зарегистрируйте функцию очистки через `onDestroy(fn)`. В ответ вы получите функцию для отмены регистрации. Если закрытие уже началось, `onDestroy` сразу вызовет `fn`.

Сначала инжектор закрывает дочерние инжекторы, затем вызывает функции очистки в обратном порядке. У сервиса, созданного через класс или фабрику, можно реализовать `[Symbol.dispose]()` или `ngOnDestroy()`. Инжектор также останавливает свои [подписки](autorun.md), если вы не выбрали ручную отписку.
