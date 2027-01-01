# makeObservable

`makeObservable(target, annotations?, options?)` применяет аннотации к указанным полям, геттерам и методам и возвращает тот же объект.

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

xmob отслеживает `seconds`, вычисляет `minutes` и привязывает действие `tick` к экземпляру `Timer`. Поле `label` без аннотации остаётся обычным.

## Как выбрать аннотацию {#annotations}

Передайте в `annotations` объект типа `AnnotationsMap<T, AdditionalKeys>`. Каждый ключ — имя существующего свойства, значение — аннотация типа `AnnotationMapEntry`.

| Член объекта         | Аннотация                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Поле                 | [`observable`, `observable.deep`, `observable.ref`, `observable.shallow`, `observable.struct`](observable.md#annotations) |
| Геттер               | [`computed`](computed.md), `computed(options)` или [`computed.struct`](computed.md#computed-struct)                       |
| Метод                | [`action` или `action.bound`](action.md#action-bound)                                                                     |
| Метод-генератор      | [`flow` или `flow.bound`](flow.md#flow-bound)                                                                             |
| Любое поле или метод | `true` для [автоматического выбора](make-auto-observable.md#inference), `false` для пропуска                              |

Имена полей с модификатором TypeScript `private` укажите во втором параметре типа, например `makeObservable<this, 'count'>(this, { count: observable })`. Для приватного поля JavaScript `#count` этот способ не подходит.

## Параметры {#options}

Общие настройки передайте третьим аргументом типа [`CreateObservableOptions`](observable.md#options). Явная аннотация, например `observable.ref`, определяет, как xmob обрабатывает конкретное поле.

Вызывайте `makeObservable`, пока объект ещё можно расширять. Если для большинства полей подходят автоматические настройки, используйте [`makeAutoObservable`](make-auto-observable.md). Чтобы указать аннотации прямо у объявлений, используйте [стандартные декораторы](/ru/stores.md#standard-decorators).
