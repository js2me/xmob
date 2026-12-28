# makeObservable

`makeObservable(target, annotations?, options?)` меняет только перечисленные поля и методы и возвращает тот же объект. В таймере xmob следит за секундами, вычисляет по ним минуты и привязывает `tick` к экземпляру. Поле `label` остаётся обычной строкой.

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

## Как выбрать аннотацию {#annotations}

В `annotations` передайте `AnnotationsMap<T, AdditionalKeys>`. Каждый ключ — имя уже существующего поля или метода. Значение типа `AnnotationMapEntry` задаёт способ его обработки.

| Член объекта         | Аннотация                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Поле                 | [`observable`, `observable.deep`, `observable.ref`, `observable.shallow`, `observable.struct`](observable.md#annotations) |
| Геттер               | [`computed`](computed.md), `computed(options)` или [`computed.struct`](computed.md#computed-struct)                       |
| Метод                | [`action` или `action.bound`](action.md#action-bound)                                                                     |
| Метод-генератор      | [`flow` или `flow.bound`](flow.md#flow-bound)                                                                             |
| Любое поле или метод | `true` для [автоматического выбора](make-auto-observable.md#inference), `false` для пропуска                              |

Имена полей с модификатором TypeScript `private` укажите во втором параметре типа, например `makeObservable<this, 'count'>(this, { count: observable })`. Обратиться по имени к полю JavaScript с `#private` нельзя.

## Параметры {#options}

Третий аргумент [`CreateObservableOptions`](observable.md#options) задаёт общие настройки. Явная аннотация вроде `observable.ref` задаёт собственные правила для конкретного поля.

Сначала инициализируйте поля. На момент вызова объект ещё должен допускать добавление свойств. Если xmob может сам определить большинство аннотаций, подойдёт [`makeAutoObservable`](make-auto-observable.md). Чтобы указать аннотации прямо у объявлений, используйте [стандартные декораторы](/ru/stores.md#standard-decorators).
