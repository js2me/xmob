# makeAutoObservable

`makeAutoObservable(target, overrides?, options?)` настраивает отслеживание на месте и возвращает тот же объект. Вызывайте функцию после инициализации полей.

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

## Как xmob распознаёт поля и методы {#inference}

Сначала xmob проверяет собственные свойства объекта, затем проходит по цепочке прототипов.

| Что нашёл xmob            | Как это работает                                                                                                                    |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Поле с данными            | Становится [наблюдаемым](observable.md). По умолчанию это касается и вложенных данных.                                              |
| Геттер                    | Становится [вычисляемым значением](computed.md). Парный сеттер работает как действие.                                               |
| Метод или поле с функцией | При вызове из отслеживаемой функции сохраняет подписку на прочитанные поля. В остальных случаях работает как [действие](action.md). |
| Синхронный генератор      | Работает как [`flow`](flow.md) и возвращает промис с возможностью отмены.                                                           |

Например, если геттер вызывает автоматически распознанный метод, геттер зависит и от полей, которые читает этот метод. Чтобы исключить такие чтения, явно пометьте метод как `action`.

По умолчанию xmob отслеживает замену функции в поле. Если присвоить `row.render` новую функцию, то `autorun`, который вызывает `row.render()`, выполнится снова и подпишется на поля, которые читает новая функция. При `autoBind: true` к экземпляру привязывается только исходная функция.

## Как изменить настройки {#overrides-and-options}

- В `overrides` типа [`AnnotationsMap<T>`](make-observable.md#annotations) перечислите только исключения. Укажите `false` для пропуска поля или метода. С `observable.ref` xmob сохранит исходную ссылку и будет следить за её заменой.
- В `options` типа [`CreateObservableOptions`](observable.md#options) укажите `autoBind: true`, чтобы обработчики сохраняли `this`. При `deep: false` xmob оставляет значения автоматически распознанных полей без преобразования.

Вызывайте `makeAutoObservable` до `Object.seal` или `Object.freeze`, пока объект ещё можно расширять. Для ручного выбора полей и методов есть [`makeObservable`](make-observable.md). Если ключи будут появляться и исчезать, используйте [`observable.object`](observable.md#observable-object).
