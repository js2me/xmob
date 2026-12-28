# makeObservable

`makeObservable(target, annotations?, options?)` змінює лише вказані члени й повертає той самий об’єкт. У таймері поле `seconds` стає спостережуваним, з нього обчислюється `minutes`, а метод `tick` залишається прив’язаним до таймера. Поле `label` залишається звичайним рядком.

```ts
import { action, computed, makeObservable, observable } from '@xmob/core';

class Timer {
  seconds = 0;
  label = 'Elapsed';

  constructor() {
    makeObservable(this, {
      seconds: observable,
      minutes: computed,
      tick: action.bound,
    });
  }

  get minutes() {
    return Math.floor(this.seconds / 60);
  }

  tick() {
    this.seconds++;
  }
}

const timer = new Timer();
timer.tick();
console.log(timer.seconds, timer.minutes); // 1 0
```

## Як вибрати анотацію {#annotations}

У параметрі `annotations` передайте об’єкт `AnnotationsMap<T, AdditionalKeys>`. Кожен ключ задає назву наявної властивості, а відповідний запис `AnnotationMapEntry` вказує xmob, як її обробити.

| Член об’єкта           | Анотація                                                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Поле                   | [`observable`, `observable.deep`, `observable.ref`, `observable.shallow`, `observable.struct`](observable.md#annotations) |
| Гетер                  | [`computed`](computed.md), `computed(options)` або [`computed.struct`](computed.md#computed-struct)                       |
| Метод                  | [`action` або `action.bound`](action.md#action-bound)                                                                     |
| Метод-генератор        | [`flow` або `flow.bound`](flow.md#flow-bound)                                                                             |
| Будь-який член об’єкта | `true`, щоб [доручити вибір xmob](make-auto-observable.md#inference), або `false`, щоб пропустити                         |

Для поля TypeScript із модифікатором `private` вкажіть назву в другому параметрі типу, як у `makeObservable<this, 'count'>(this, { count: observable })`. До полів JavaScript виду `#private` не можна звернутися за назвою.

## Параметри {#options}

Третій аргумент [`CreateObservableOptions`](observable.md#options) задає параметри за замовчуванням для членів об’єкта. Явна анотація на зразок `observable.ref` має пріоритет для відповідного поля.

Спочатку ініціалізуйте поля й переконайтеся, що об’єкт ще можна розширювати. Щоб xmob вибрав більшість анотацій, використовуйте [`makeAutoObservable`](make-auto-observable.md). Щоб розташувати анотації поруч з оголошеннями, використовуйте [стандартні декоратори](/uk/stores.md#standard-decorators).
