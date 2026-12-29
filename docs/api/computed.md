# computed

`computed(read, options?)` calculates a value when you ask for it and tracks the fields used in the calculation. Its subscribers update when the result changes.

If you only need to show whether an item is sold out, the difference between two items and one doesn’t matter. Here `autorun` prints `false` once and waits until the stock reaches zero to print `true`.

```ts
import { autorun, computed, observable } from '@xmob/core';

const stock = observable.box(2);
const soldOut = computed(() => stock.get() === 0);
const stop = autorun(() => console.log(soldOut.get())); // false

stock.set(1); // still false, no output
stock.set(0); // true
stop();
```

## Read, write or decorate a getter {#signatures-and-return-values}

- `computed(read, options?)` creates a read-only `IComputedValue<T>`. Call `get(): T` to read it.
- Add a setter with `computed(read, { set, ...options })` to get an `IWritableComputedValue<T>` with both `get(): T` and `set(value: T): void`.
- `computed(options)` gives you a decorator or annotation for a class getter.

Keep `read: () => T` synchronous and free of side effects. Each run collects its own dependencies. If a change should send a request or update another store, use [`reaction`](reaction.md).

## Options

For a standalone calculation, pass `IComputedValueOptions<T>` after `read`.

| Option      | Behavior                                                                                                                                                  |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `equals`    | Compares `previous` and `next` with `Object.is` by default. Returning `true` keeps the old result and skips notifications. See [`comparer`](comparer.md). |
| `set`       | `set(value)` changes the inputs inside an [action](action.md). Without it the result is read-only.                                                        |
| `context`   | The `this` value for the standalone getter and setter. Arrow functions keep their lexical `this`.                                                         |
| `keepAlive` | Set to `true` to keep the cached result and input subscriptions after the last reader leaves. Defaults to `false`.                                        |
| `name`      | An optional label for the calculation.                                                                                                                    |

## When xmob reuses a result {#cache-lifetime}

- The first `get()` calls `read`. If an input changes, the next `get()` sees the new result, even in the middle of a batch.
- Readers share a cached result while there are subscribers. The cache also lasts throughout an [action](action.md) or [transaction](transaction.md).
- With no subscribers left at the end of the outer batch, later reads may calculate the result again. Use `keepAlive` with care because it can keep an external subscription open. [Server renders and models awaiting activation](/computed.md#keep-a-result-between-independent-reads) use a temporary cache.

## Write through a setter {#writable-values}

The setter converts hours back to minutes. After `hours.set(1.5)`, the stored value is `90`. Reading `hours` still uses the same formula.

```ts
import { computed, observable } from '@xmob/core';

const minutes = observable.box(30);
const hours = computed(() => minutes.get() / 60, {
  set: (value: number) => minutes.set(value * 60),
});

hours.set(1.5);
console.log(minutes.get(), hours.get()); // 90 1.5
```

A getter that reads itself throws [xmob 3](/errors/3.md). Writing to a computed value without a setter throws [xmob 4](/errors/4.md).

## computed.struct

Annotate a class getter with `computed` or let [`makeAutoObservable`](make-auto-observable.md) infer it. Read the property directly.

Use `computed.struct` (also exported as `computedStruct`) if the getter creates a new object on every run. It compares nested values. Here both `0` and `0.2` round to pixel `0`, so the second object causes no update.

```ts
import { autorun, computed, observable } from '@xmob/core';

class Cursor {
  @observable accessor x = 0;

  @computed.struct
  get pixel() {
    return { x: Math.round(this.x) };
  }
}

const cursor = new Cursor();
const stop = autorun(() => console.log(cursor.pixel.x)); // 0
cursor.x = 0.2; // another { x: 0 }, no output
cursor.x = 0.8; // 1
stop();
```

The [standard decorator forms](/stores.md#standard-decorators) include `@computed` and `@computed({ keepAlive: true })`. For structural comparison in an annotation map, write `{ pixel: computed.struct }`. For a standalone calculation, pass `{ equals: comparer.structural }`.
