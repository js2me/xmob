# Observable stores

An [observable](api/observable.md) records which fields a view or reaction reads. When one of those fields changes, xmob can run that reader again. You can try the core examples in a TypeScript module without a UI framework or Vite plugin.

## Start with a plain object

```ts
import { autorun, observable } from '@xmob/core';

const review = observable({
  owner: { name: 'Ada' },
  files: ['index.ts'],
  done: 0,
});

const stop = autorun(() => {
  console.log(review.owner.name, review.done, review.files.length);
});

review.done++;
review.owner.name = 'Lin';
review.files.push('test.ts');
stop();
```

The first run prints `Ada 0 1`. The final run prints `Lin 1 2`. Keep the value returned by `observable` and use it for subsequent reads and writes. Deep conversion wraps plain objects, arrays, maps and sets. If you still hold the original plain object, writes through that reference bypass the observable.

For a single value, use [`const count = observable.box(0)`](api/observable-box.md), then `count.get()` and `count.set(1)`. A field such as `review.done` already supports assignment.

By default `observable.box(value)` converts nested plain objects and collections. Use `observable.box(value, { deep: false })` to keep the original object and track only its replacement.

```ts
import { observable } from '@xmob/core';

const response = { name: 'Ada' };
const user = observable.box(response, { deep: false });
console.log(user.get() === response); // true
user.set({ name: 'Lin' }); // replacing the reference notifies observers
```

## Give a class behavior

[`makeAutoObservable(this)`](api/make-auto-observable.md) instruments the existing instance. It turns fields into observable values, getters into computed values, methods into auto actions and synchronous generator methods into flows.

```ts
import { makeAutoObservable } from '@xmob/core';

class Review {
  files = ['index.ts', 'test.ts'];
  reviewed = new Set<string>();

  constructor() {
    makeAutoObservable(this, {}, { autoBind: true });
  }

  get remaining() {
    return this.files.filter((file) => !this.reviewed.has(file));
  }

  mark(file: string) {
    this.reviewed.add(file);
  }
}

const review = new Review();
const mark = review.mark;
mark('index.ts');
console.log(review.remaining); // ['test.ts']
```

The `autoBind` option keeps `this` when you pass a method to another function. An arrow field also keeps its receiver. Initialize fields before calling `makeAutoObservable` so xmob can find them. Call it before `Object.preventExtensions`, `Object.seal` or `Object.freeze` because it adds a non-enumerable symbol to the instance. A nested class instance keeps its identity and can instrument its own fields.

## Choose what to observe

Use overrides on `makeAutoObservable` to change a few fields. Use [`makeObservable`](api/make-observable.md) to list exactly the members you want to instrument.

```ts
import { action, computed, makeObservable, observable } from '@xmob/core';

class Queue {
  items: string[] = [];
  client: AbortController | null = null;

  constructor() {
    makeObservable(this, {
      items: observable.shallow,
      client: observable.ref,
      empty: computed,
      enqueue: action.bound,
    });
  }

  get empty() {
    return this.items.length === 0;
  }

  enqueue(file: string) {
    this.items.push(file);
  }
}
```

| Annotation                        | What changes trigger readers                                                        |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| `observable` or `observable.deep` | Replacement and reads of recursively enhanced values                                |
| `observable.ref`                  | Replacement of the field, preserving the value as supplied                          |
| `observable.shallow`              | Replacement and changes to the immediate container. Nested plain values stay plain. |
| `observable.struct`               | Assigning a structurally different value. Treat the assigned object as immutable.   |
| `false`                           | Exclude the member from automatic annotation                                        |

Use a reference for opaque clients or cyclic external data. Recursive conversion expects acyclic input. For keys added at runtime, use [an observable object or map](collections.md). To add known fields to an existing instance, [`extendObservable(target, { enabled: true })`](api/extend-observable.md) returns the same target with the new fields. Repeating an existing observable key throws [`Already observable` (xmob 6)](errors/6.md).

## Standard decorators

Use TypeScript 5.5 or later with `experimentalDecorators` disabled. With decorators, you can declare the behavior beside each field and omit the constructor call.

```ts
import { actionBound, computed, observable } from '@xmob/core';

class Counter {
  @observable accessor count = 0;

  @computed get doubled() {
    return this.count * 2;
  }

  @actionBound increment() {
    this.count++;
  }
}
```

The named forms `observableRef`, `observableShallow`, `observableDeep`, `observableStruct`, `computedStruct`, `actionBound` and `flowBound` also work as annotations. The [Vite plugin](vite.md) processes standard decorators before the framework plugin parses the source.
