# makeObservable

`makeObservable(target, annotations?, options?)` змінює лише вказані члени й повертає той самий об’єкт.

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

xmob відстежує `seconds`, обчислює `minutes` і прив’язує дію `tick` до екземпляра `Timer`. Поле `label` без анотації залишається звичайним.

## Як вибрати анотацію {#annotations}

У параметрі `annotations` передайте об’єкт `AnnotationsMap<T, AdditionalKeys>`. Кожен ключ задає назву наявної властивості, а відповідний запис `AnnotationMapEntry` вказує xmob, як її обробити.

| Член об’єкта           | Анотація                                                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Поле                   | [`observable`, `observable.deep`, `observable.ref`, `observable.shallow`, `observable.struct`](observable.md#annotations) |
| Гетер                  | [`computed`](computed.md), `computed(options)` або [`computed.struct`](computed.md#computed-struct)                       |
| Метод                  | [`action` або `action.bound`](action.md#action-bound)                                                                     |
| Метод-генератор        | [`flow` або `flow.bound`](flow.md#flow-bound)                                                                             |
| Будь-який член об’єкта | `true`, щоб [доручити вибір xmob](make-auto-observable.md#inference), або `false`, щоб пропустити                         |

Назви полів із модифікатором TypeScript `private` вкажіть у другому параметрі типу, наприклад `makeObservable<this, 'count'>(this, { count: observable })`. Для приватного поля JavaScript `#count` цей спосіб не підходить.

## Параметри {#options}

Третій аргумент [`CreateObservableOptions`](observable.md#options) задає параметри за замовчуванням для членів об’єкта. Явна анотація на зразок `observable.ref` має пріоритет для відповідного поля.

Викликайте `makeObservable`, доки об’єкт ще можна розширювати. Щоб xmob вибрав більшість анотацій, використовуйте [`makeAutoObservable`](make-auto-observable.md). Щоб розташувати анотації поруч з оголошеннями, використовуйте [стандартні декоратори](/uk/stores.md#standard-decorators).
