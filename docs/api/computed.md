# computed

`computed(read, options?)` derives a value from observable reads. The calculation runs on demand. A reader that depends only on this result can skip an update when it stays equal.

```ts
import { autorun, computed, observable } from '@xmob/core';

const stock = observable.box(2);
const soldOut = computed(() => stock.get() === 0);
const stop = autorun(() => console.log(soldOut.get())); // false

stock.set(1); // still false, no output
stock.set(0); // true
stop();
```

## Signatures and return values

- `computed(read, options?)` returns an `IComputedValue<T>` with `get(): T`.
- `computed(read, { set, ...options })` returns an `IWritableComputedValue<T>` with `get(): T` and `set(value: T): void`.
- `computed(options)` returns a getter decorator or annotation with those options.

`read: () => T` should be a synchronous calculation without side effects. Each evaluation tracks the observable values it reads. If the calculation needs to start a request or write to another store, use [`reaction`](reaction.md).

## Options

Pass an `IComputedValueOptions<T>` object as the second argument to configure a standalone value.

| Option      | Behavior                                                                                                                                                       |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `equals`    | `equals(previous, next)` defaults to `Object.is`. Returning `true` retains the previous result and skips notifying its readers. See [`comparer`](comparer.md). |
| `set`       | `set(value)` updates the source state inside an [action](action.md). Omit for a read-only value.                                                               |
| `keepAlive` | Defaults to `false`. Set to `true` to retain the cache and its input subscriptions after the last reader leaves.                                               |
| `name`      | Optional name for the calculation.                                                                                                                             |

## Cache lifetime

- The first `get()` evaluates `read`. After an input changes, the next read sees the new result, even inside a batch.
- Readers share the cache while subscribed and throughout an [action](action.md) or [transaction](transaction.md).
- Once the outer batch ends without subscribers, separate reads can evaluate again. Use `keepAlive` sparingly, especially with external subscriptions. [Server rendering and model preparation](/computed.md#keep-a-result-between-independent-reads) use a temporary cache.

## Writable values

The setter changes the inputs. The next `get()` still runs the calculation when needed.

```ts
import { computed, observable } from '@xmob/core';

const minutes = observable.box(30);
const hours = computed(() => minutes.get() / 60, {
  set: (value: number) => minutes.set(value * 60),
});

hours.set(1.5);
console.log(minutes.get(), hours.get()); // 90 1.5
```

A recursive read throws [xmob 3](/errors/3.md). A runtime write without a setter throws [xmob 4](/errors/4.md).

## computed.struct

Use `computed` on a class getter or let [`makeAutoObservable`](make-auto-observable.md) infer it. Read the property directly. `computed.struct` (also exported as `computedStruct`) compares results recursively. It is useful when several input values can produce equivalent objects.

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

With [standard decorators](/stores.md#standard-decorators), `@computed` and `@computed({ keepAlive: true })` also apply to getters. In an annotation map, use `{ pixel: computed.struct }`. For a standalone function, pass `{ equals: comparer.structural }`.
