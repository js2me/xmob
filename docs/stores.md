# Observable stores

A store holds the data your app works with. Make the store [observable](api/observable.md) and xmob can tell which components and reactions depend on each field. You can run every example on this page in plain TypeScript.

## Track changes to an object {#start-with-a-plain-object}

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

The initial run of `autorun` prints `Ada 0 1`. The next three lines are `Ada 1 1`, `Lin 1 1` and `Lin 1 2`. Calling `stop()` ends the subscription.

Use the object that `observable` returns. Writing through a reference to the original object bypasses tracking. By default xmob also wraps nested plain objects, arrays, maps and sets.

For a single value, use [`observable.box`](api/observable-box.md). After `const count = observable.box(0)`, `count.get()` returns `0`. Call `count.set(1)` to change it.

A box normally wraps objects and collections too. If you only care when a new response arrives, `{ deep: false }` keeps the response object intact and tracks replacements.

```ts
import { observable } from '@xmob/core';

const response = { name: 'Ada' };
const user = observable.box(response, { deep: false });
console.log(user.get() === response); // true
user.set({ name: 'Lin' }); // replacing the reference notifies observers
```

## A store with methods and getters {#give-a-class-behavior}

[`makeAutoObservable`](api/make-auto-observable.md) turns getters into computed values. Here `remaining` returns the files still waiting for review, so you don’t have to keep a second list in sync.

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

With `autoBind: true`, `mark('index.ts')` and `review.mark('index.ts')` both use `review` as `this`. An arrow function field also keeps `this`. See [how xmob infers annotations](api/make-auto-observable.md#inference) for methods, getters and generators.

Initialize fields before calling `makeAutoObservable`. Call it before `Object.preventExtensions`, `Object.seal` or `Object.freeze` because xmob adds a non-enumerable symbol property. A nested instance of another class stays intact and can set up its own tracking.

## Which changes matter? {#choose-what-to-observe}

Use [`makeObservable`](api/make-observable.md) to specify which fields to track and how deeply. If most defaults suit you, pass just the exceptions to `makeAutoObservable`.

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

Here xmob tracks changes to `items` and replacement of `client`. The `empty` getter tells you whether the queue is empty. Using `action.bound` keeps `enqueue` bound to the instance.

| Annotation                        | What xmob tracks                                                                            |
| --------------------------------- | ------------------------------------------------------------------------------------------- |
| `observable` or `observable.deep` | Replacing the field and changing nested values that the reader used                         |
| `observable.ref`                  | Replacing the field. The object keeps its identity.                                         |
| `observable.shallow`              | Replacing the collection or changing its contents. Plain items stay plain.                  |
| `observable.struct`               | Assigning a different snapshot, compared by content. Leave the previous snapshot untouched. |
| `false`                           | Nothing for this member                                                                     |

Deep conversion expects data without cycles. Use `observable.ref` for a client from another library or for data with circular references.

For dynamic keys, use an [observable object or map](collections.md). [`extendObservable`](api/extend-observable.md) adds known fields to an existing instance and returns it. An already observable key causes [xmob 6](errors/6.md).

## Standard decorators

In TypeScript 5.5 or later, turn off `experimentalDecorators` to use standard decorators. You can then mark each field or method where you declare it and skip the call in the constructor.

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

You can also use `observableRef`, `observableShallow`, `observableDeep`, `observableStruct`, `computedStruct`, `actionBound` and `flowBound` in an annotation map. The [Vite plugin](vite.md) handles standard decorators before React or Solid processes the file.
