# action

`action(fn)` возвращает функцию, которая объединяет изменения внутри `fn`. Реакции запускаются, когда `fn` завершает работу.

Например, чтобы сдвинуть диапазон и сохранить его длину, измените обе границы в одном действии.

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

Вызов `move(2)` сдвигает обе границы и возвращает `7`. В консоли сразу после `0 5` появляется `2 7`. Если изменить границы по отдельности, `autorun` выведет ещё и промежуточные значения `2 5`.

## Как объявить действие {#signatures}

- `action(fn)` сохраняет параметры и тип результата `fn`. Вариант `action(name, fn)` принимает имя для совместимости с MobX.
- Для метода класса подойдут декораторы `@action` и `@action(name)`. Можно также указать `action` в [списке аннотаций](make-observable.md#annotations).
- Проверить, является ли функция действием, можно через [`isAction(fn)`](is-observable.md#functions).

Если одно действие вызывает другое, реакции запускаются после завершения внешнего действия. При исключении xmob сохраняет уже внесённые изменения.

Если вы вызываете действие из реакции, реакция не подписывается на поля, которые читает `fn`.

В асинхронной функции действие завершается на первом `await`. Изменения после `await` объединяйте через [`runInAction`](run-in-action.md). Для нескольких асинхронных шагов подойдёт [`flow`](flow.md).

## action.bound

Если передать метод как обработчик события, при вызове он может потерять `this`. Привяжите метод к экземпляру через `action.bound`. Тогда даже при отдельном вызове `increment()` метод обновит счётчик `counter`.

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
