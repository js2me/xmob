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

`autorun` first prints `Ada 0 1`. Each of the next three lines changes something it read, so it prints `Ada 1 1`, `Lin 1 1` and finally `Lin 1 2`. After `stop()` it prints nothing more.

Use the object that `observable` returns. Writing through a reference to the original object bypasses tracking. By default xmob also wraps nested plain objects, arrays, maps and sets.

You can assign to `review.done` directly. For a number that lives on its own, create a [box](api/observable-box.md) with `const count = observable.box(0)`. Read it with `count.get()` and change it with `count.set(1)`.

A box normally wraps objects and collections too. If you only care when a new response arrives, `{ deep: false }` keeps the response object intact and tracks replacements.

```ts
import { observable } from '@xmob/core';

const response = { name: 'Ada' };
const user = observable.box(response, { deep: false });
console.log(user.get() === response); // true
user.set({ name: 'Lin' }); // replacing the reference notifies observers
```

## A store with methods and getters {#give-a-class-behavior}

Suppose you want to mark files as reviewed and list the ones left to check. A class can hold the data, the `mark` method and the `remaining` getter. [`makeAutoObservable(this)`](api/make-auto-observable.md) sets up tracking on that instance.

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

`files` and `reviewed` are observable. `remaining` is a computed value. `mark` is an auto action, and `autoBind` lets you call it as `mark('index.ts')` without losing `this`. An arrow function field would keep `this` too. Synchronous generator methods become flows.

Initialize fields before calling `makeAutoObservable`. Call it before `Object.preventExtensions`, `Object.seal` or `Object.freeze` because xmob adds a non-enumerable symbol property. A nested instance of another class stays intact and can set up its own tracking.

## Which changes matter? {#choose-what-to-observe}

In this queue we want to track items entering and leaving the array and the replacement of the request controller. [`makeObservable`](api/make-observable.md) lets us list those fields and specify what each one tracks. If most defaults already suit you, pass just the exceptions to `makeAutoObservable`.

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

| Annotation                        | What xmob tracks                                                                            |
| --------------------------------- | ------------------------------------------------------------------------------------------- |
| `observable` or `observable.deep` | Replacing the field and changing nested values that the reader used                         |
| `observable.ref`                  | Replacing the field. The object keeps its identity.                                         |
| `observable.shallow`              | Replacing the collection or changing its contents. Plain items stay plain.                  |
| `observable.struct`               | Assigning a different snapshot, compared by content. Leave the previous snapshot untouched. |
| `false`                           | Nothing for this member                                                                     |

Deep conversion expects data without cycles. Use `observable.ref` for a client from another library or for data with circular references.

When keys come from user input, try an [observable object or map](collections.md). To add a known field to an existing instance, call [`extendObservable(target, { enabled: true })`](api/extend-observable.md). It returns `target`. If the key is already observable you’ll get [xmob 6](errors/6.md).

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
