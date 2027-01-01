# action

`action(fn)` обгортає функцію для повторних викликів. Кожен виклик групує записи й не додає внутрішні читання до залежностей коду, який її викликав.

Змінюйте обидві межі діапазону в одній дії, щоб підписники не побачили діапазон хибної довжини.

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

Виклик `move(2)` зсуває обидві межі й повертає `7`. У консолі одразу після `0 5` з’являється `2 7`. Якщо змінити межі окремо, `autorun` виведе ще й проміжні значення `2 5`.

## Як оголосити дію {#signatures}

- `action(fn)` зберігає параметри й тип результату `fn`. Для сумісності з MobX форма `action(name, fn)` приймає ім’я.
- Для методу класу використайте `@action` чи `@action(name)`. Також можна вказати `action` в [мапі анотацій](make-observable.md#annotations).
- Перевірте за допомогою [`isAction(fn)`](is-observable.md#functions), чи є функція дією.

Обгортка одразу викликає `fn`. Реакції чекають на завершення зовнішньої групи змін. Якщо `fn` викине виняток, попередні записи збережуться.

Перший `await` завершує синхронну частину виклику. Групуйте подальші записи через [`runInAction`](run-in-action.md) або використайте [`flow`](flow.md) для кількох асинхронних кроків.

## action.bound

Якщо передати метод як обробник події, під час виклику він може втратити `this`. Прив’яжіть метод до екземпляра через `action.bound`. Тоді навіть окремий виклик `increment()` оновить лічильник `counter`.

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

Зі [стандартними декораторами](/uk/stores.md#standard-decorators) позначте метод як `@actionBound`. Щоб прив’язати всі автоматично визначені методи, передайте `autoBind: true` у [`makeAutoObservable`](make-auto-observable.md).
