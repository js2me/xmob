# makeObservable

`makeObservable(target, annotations?, options?)` applies annotations to the listed members and returns the same object. Omitted members keep their original behavior.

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

## Annotations

`annotations` is an `AnnotationsMap<T, AdditionalKeys>`. Each `AnnotationMapEntry` selects how to handle a property present at the time of the call.

| Member           | Annotation                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Field            | [`observable`, `observable.deep`, `observable.ref`, `observable.shallow`, `observable.struct`](observable.md#annotations) |
| Getter           | [`computed`](computed.md), `computed(options)` or [`computed.struct`](computed.md#computed-struct)                        |
| Method           | [`action` or `action.bound`](action.md#action-bound)                                                                      |
| Generator method | [`flow` or `flow.bound`](flow.md#flow-bound)                                                                              |
| Any member       | `true` for [inference](make-auto-observable.md#inference) or `false` to skip                                              |

For TypeScript private members, include their names in the second type parameter, for example `makeObservable<this, 'count'>(this, { count: observable })`. Native `#private` fields cannot be addressed by a property name.

## Options

Pass [`CreateObservableOptions`](observable.md#options) as the third argument. Options apply to the target's members. A specific annotation such as `observable.ref` supplies its own conversion rules.

Initialize fields before calling `makeObservable` and keep the instance extensible during setup. To annotate most members, use [`makeAutoObservable`](make-auto-observable.md). For annotations beside the declarations, see [standard decorators](/stores.md#standard-decorators).
