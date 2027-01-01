# createInjector

`createInjector(providers?, parent?)` возвращает новый `Injector`. Передайте `parent`, чтобы получить доступ к сервисам родителя. Без `parent` функция создаёт независимый корневой инжектор.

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

`tab.get(Session)` и `root.get(Session)` возвращают один экземпляр. Он принадлежит `root` и остаётся доступным после `tab.destroy()`.

## Как зарегистрировать сервис {#providers}

В списке `readonly Provider[]` укажите провайдеры сервисов. Инжектор создаёт сервис при первом обращении и хранит его до закрытия. В дочернем инжекторе можно зарегистрировать другой провайдер для того же `Token<T>`.

| Регистрация                                           | Результат                                                                                        |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `Service` или `{ provide: Token, useClass: Service }` | Инжектор вызывает конструктор класса `Type<T>` без аргументов.                                   |
| `{ provide: Token, useFactory: fn }`                  | Инжектор вызывает `fn()` в своём контексте и сохраняет результат.                                |
| `{ provide: Token, useValue: value }`                 | Инжектор возвращает готовое значение. Если оно использует ресурсы, освободите их самостоятельно. |
| `{ provide: Token, useExisting: Other }`              | По токенам `Token` и `Other` доступен один и тот же экземпляр.                                   |

Замените провайдер до первого обращения к нему. Если он уже вернул значение, попытка замены приведёт к ошибке [xmob 9](/ru/errors/9.md).

## Методы инжектора {#injector-methods}

- `get(token, options?)` возвращает значение по токену и принимает те же [параметры поиска, что и `inject.get`](inject.md#parameters-and-return-value).
- `run(fn)` делает инжектор текущим на время синхронного вызова `fn` и возвращает её результат.
- `provide(providers)` регистрирует провайдеры в текущем инжекторе.
- `createChild(providers?)` возвращает дочерний инжектор со своими провайдерами.
- `destroy()` закрывает инжектор. Повторный вызов безопасен. После закрытия `get` выбрасывает ошибку [xmob 7](/ru/errors/7.md). Метод `[Symbol.dispose]()` тоже вызывает `destroy()`.

## Как завершить работу сервиса {#lifetime}

Чтобы отменить запрос при закрытии инжектора, передайте `inject.get(Injector).signal` типа `AbortSignal` в `fetch`. При отправке сигнала отмены свойство `destroyed` меняется на `true`.

Метод `onDestroy(fn)` регистрирует обработчик очистки и возвращает функцию для отмены регистрации. Если инжектор уже закрывается, `onDestroy` сразу вызывает `fn`.

Сначала инжектор закрывает дочерние инжекторы, затем вызывает обработчики в обратном порядке регистрации. Для сервиса, который инжектор создал через класс или фабрику, можно реализовать `[Symbol.dispose]()` или `ngOnDestroy()`. Инжектор также останавливает свои [подписки](autorun.md), если вы не выбрали ручную отписку.
