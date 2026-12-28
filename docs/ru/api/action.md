# action

`action(fn)` возвращает функцию, которую можно вызывать многократно. Каждый вызов объединяет записи в одну группу. Чтение внутри действия не добавляет зависимостей тому, кто его вызвал.

В примере `move(2)` сдвигает обе границы диапазона. Подписчик увидит `0 5` и сразу `2 7`. Промежуточная пара `2 5` в консоль не попадёт.

```ts
import { action, autorun, observable } from '@xmob/core';

const range = observable({ start: 0, end: 5 });
const move = action((by: number) => {
  range.start += by;
  range.end += by;
  return range.end;
});

const stop = autorun(() => console.log(range.start, range.end)); // 0 5
move(2); // 2 7
stop();
```

## Как объявить действие {#signatures}

- `action(fn)` сохраняет параметры и тип результата `fn`. Вариант `action(name, fn)` принимает имя для совместимости с MobX.
- Для метода класса подойдут декораторы `@action` и `@action(name)`. Можно также указать `action` в [списке аннотаций](make-observable.md#annotations).
- Проверить, является ли функция действием, можно через [`isAction(fn)`](is-observable.md#functions).

При вызове обёртки `fn` выполняется сразу. Реакции ждут завершения самого внешнего действия. Если `fn` выбросит исключение, уже внесённые изменения сохранятся.

Первый `await` завершает синхронную часть вызова. Записи после него объединяйте через [`runInAction`](run-in-action.md). Для нескольких асинхронных шагов подойдёт [`flow`](flow.md).

## action.bound

По умолчанию `this` зависит от способа вызова метода. Если вы передаёте метод как обработчик, привяжите его к экземпляру через `action.bound` или `actionBound`. В примере отдельный вызов `increment()` по-прежнему меняет `counter`.

```ts
import { action, makeObservable, observable } from '@xmob/core';

class Counter {
  count = 0;

  constructor() {
    makeObservable(this, { count: observable, increment: action.bound });
  }

  increment() {
    this.count++;
  }
}

const counter = new Counter();
const increment = counter.increment;
increment();
console.log(counter.count); // 1
```

Если используете [стандартные декораторы](/ru/stores.md#standard-decorators), поставьте над методом `@actionBound`. Чтобы сразу привязать все методы, которые xmob определил автоматически, передайте `autoBind: true` в [`makeAutoObservable`](make-auto-observable.md).
