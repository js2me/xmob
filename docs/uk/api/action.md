# action

`action(fn)` обгортає функцію для повторних викликів. Кожен виклик групує записи й не додає внутрішні читання до залежностей коду, який її викликав.

Тут `move(2)` змінює обидві межі діапазону. Підписник бачить `0 5`, потім `2 7`. Проміжного стану `2 5` він не бачить.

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

## Як оголосити дію {#signatures}

- `action(fn)` зберігає параметри й тип результату `fn`. Для сумісності з MobX форма `action(name, fn)` приймає ім’я.
- Для методу класу використайте `@action` чи `@action(name)`. Також можна вказати `action` в [мапі анотацій](make-observable.md#annotations).
- Перевірте за допомогою [`isAction(fn)`](is-observable.md#functions), чи є функція дією.

Обгортка одразу викликає `fn`. Реакції чекають на завершення зовнішньої групи змін. Якщо `fn` викине виняток, попередні записи збережуться.

Перший `await` завершує синхронну частину виклику. Групуйте подальші записи через [`runInAction`](run-in-action.md) або використайте [`flow`](flow.md) для кількох асинхронних кроків.

## action.bound

Зазвичай `this` залежить від способу виклику методу. Щоб передавати метод іншим функціям, виберіть `action.bound` або іменований експорт `actionBound`. Нижче `increment()` оновить `counter` навіть за окремого виклику.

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
