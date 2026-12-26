# Computed values

Put a calculation in a getter when the answer follows from existing state. A computed value records its own dependencies and evaluates lazily. Its readers can skip updates when the answer stays the same.

## Derive a value

```ts
import { autorun, computed, observable } from '@xmob/core';

const files = observable.array(['one.ts', 'two.ts']);
const empty = computed(() => files.length === 0);
const stop = autorun(() => console.log(empty.get()));

files.pop(); // still false
files.pop(); // true
stop();
```

The reader prints `false` and `true`. The first removal changes the length but leaves the computed result unchanged. [`makeAutoObservable`](stores.md#give-a-class-behavior) gives class getters this behavior automatically.

While observed, a computed value caches its answer. When its last reader leaves, xmob releases the cache and subscriptions. Standalone `get()` calls can evaluate the getter every time. Use `keepAlive: true` only when retaining those dependencies for the full lifetime is intentional.

## Compare results

```ts
import { comparer, computed, observable } from '@xmob/core';

const files = observable.array(['one.ts', 'diagram.png']);
const sources = computed(() => files.filter((name) => name.endsWith('.ts')), {
  equals: comparer.shallow,
});
console.log(sources.get());
```

A filter returns a fresh array. A shallow comparison can avoid notifying readers when the names and their order remain unchanged.

| Comparer              | Rule                              |
| --------------------- | --------------------------------- |
| `comparer.default`    | `Object.is`                       |
| `comparer.identity`   | Strict equality with `===`        |
| `comparer.shallow`    | Compare one level of entries      |
| `comparer.structural` | Compare nested values recursively |

The same functions are exported as `compareDefault`, `compareIdentity`, `compareShallow` and `compareStructural`. Use `computed.struct` for a structurally compared class getter. Comparisons cost work, so use them when they avoid a more expensive update.

## Write through a computed value

```ts
import { computed, observable } from '@xmob/core';

const bytes = observable.box(1024);
const kib = computed(() => bytes.get() / 1024, {
  set: (next: number) => bytes.set(next * 1024),
});

kib.set(2);
console.log(bytes.get()); // 2048
```

The setter runs inside an action. Keep writes out of the getter. Reading the same computed recursively throws `Computed cycle`. For an external side effect, use a [reaction](reactions.md).

The [signals entry point](signals.md) also exports a function called `computed`. That version returns a callable signal and accepts `equal`. The core version returns an object with `get()` and accepts `equals`.
