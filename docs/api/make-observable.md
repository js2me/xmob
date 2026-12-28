# makeObservable

`makeObservable(target, annotations?, options?)` changes only the members you list and returns the same object. In this timer, `seconds` is observable, `minutes` derives from it and `tick` stays bound to the timer. The `label` field stays a plain string.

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

## Which annotation to use {#annotations}

Pass an `AnnotationsMap<T, AdditionalKeys>` as `annotations`. Each key names an existing property, and its `AnnotationMapEntry` tells xmob how to handle it.

| Member           | Annotation                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Field            | [`observable`, `observable.deep`, `observable.ref`, `observable.shallow`, `observable.struct`](observable.md#annotations) |
| Getter           | [`computed`](computed.md), `computed(options)` or [`computed.struct`](computed.md#computed-struct)                        |
| Method           | [`action` or `action.bound`](action.md#action-bound)                                                                      |
| Generator method | [`flow` or `flow.bound`](flow.md#flow-bound)                                                                              |
| Any member       | `true` to [let xmob decide](make-auto-observable.md#inference), `false` to skip it                                        |

For a TypeScript `private` field, include the name in the second type parameter, as in `makeObservable<this, 'count'>(this, { count: observable })`. JavaScript `#private` fields aren’t accessible by name.

## Options

The third argument, [`CreateObservableOptions`](observable.md#options), sets defaults for the object’s members. An explicit annotation such as `observable.ref` takes precedence for that field.

Initialize the fields first and make sure the object is still extensible. If you want xmob to choose annotations for most members, use [`makeAutoObservable`](make-auto-observable.md). To put each annotation next to its declaration, use [standard decorators](/stores.md#standard-decorators).
