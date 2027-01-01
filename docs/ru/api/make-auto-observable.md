# makeAutoObservable

`makeAutoObservable(target, overrides?, options?)` автоматически подбирает аннотации для полей, геттеров и методов и возвращает тот же объект. Вызывайте функцию после инициализации полей.

```ts
import { makeAutoObservable } from '@xmob/core';

class Cart {
  items: string[] = [];
  client = new AbortController();

  constructor() {
    makeAutoObservable(this, { client: false }, { autoBind: true });
  }

  get count() {
    return this.items.length;
  }

  add(name: string) {
    this.items.push(name);
  }
}

const cart = new Cart();
const add = cart.add;
add('Tea');
console.log(cart.count); // 1
```

Параметр `client: false` исключает поле `client` из наблюдения. Благодаря `autoBind: true` при вызове `add('Tea')` значение `this` по-прежнему указывает на `cart`.

## Как xmob распознаёт поля и методы {#inference}

Сначала xmob проверяет собственные свойства объекта, затем проходит по цепочке прототипов.

| Свойство                  | Как xmob его обрабатывает                                                                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Поле с данными            | Делает поле [наблюдаемым](observable.md). По умолчанию это относится и к вложенным данным.                                                                |
| Геттер                    | Создаёт [вычисляемое значение](computed.md). Если есть сеттер, xmob выполняет его как действие.                                                           |
| Метод или поле с функцией | При вызове из реакции или вычисляемого геттера xmob отслеживает поля, которые читает функция. В остальных случаях выполняет её как [действие](action.md). |
| Синхронный генератор      | Оборачивает генератор в [`flow`](flow.md). При вызове вы получаете промис, который можно отменить.                                                        |

Если геттер или реакция не должны зависеть от полей, которые читает метод, явно пометьте метод как `action`.

По умолчанию xmob отслеживает замену функции в поле. При замене `row.render` реакция `autorun(() => row.render())` запускается снова и подписывается на поля, которые читает новая функция. Параметр `autoBind: true` привязывает к экземпляру только исходную функцию.

## Как изменить настройки {#overrides-and-options}

- В `overrides` типа [`AnnotationsMap<T>`](make-observable.md#annotations) перечислите исключения. Укажите `false` для пропуска поля или метода и `observable.ref` для отслеживания замены значения поля.
- В `options` типа [`CreateObservableOptions`](observable.md#options) укажите `autoBind: true`, чтобы обработчики сохраняли `this`. Если задать `deep: false`, xmob сохраняет исходные значения автоматически распознанных полей без преобразования.

Вызовите `makeAutoObservable` до `Object.seal` или `Object.freeze`, пока объект ещё можно расширять. Для ручного выбора аннотаций используйте [`makeObservable`](make-observable.md). Для переменного набора ключей подойдёт [`observable.object`](observable.md#observable-object).
