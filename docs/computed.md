# Computed values

Put a calculation in a getter when the answer follows from existing state. A [computed value](api/computed.md) records its own dependencies and evaluates lazily. Its readers can skip updates when the answer stays the same.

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

## When the cache is shared

An [action or transaction](actions.md#batch-writes) shares a computed result across repeated reads, even when there are no subscribers. Nested actions use the same cache. Changing an input makes the next read check the result immediately.

```ts
import { computed, observable, runInAction } from '@xmob/core';

const compact = observable.box(false);
const images = computed(() => ({ size: compact.get() ? 64 : 128 }));

runInAction(() => {
  const first = images.get();
  console.log(images.get() === first); // true
  compact.set(true);
  console.log(images.get().size); // 64
  console.log(images.get() === first); // false
});
```

The same rule applies to `@computed` getters and methods wrapped by `makeAutoObservable`. Reading a computed value twice inside another getter also shares the result for that evaluation.

A reaction or view keeps the cache alive while subscribed. At the end of the outermost batch, xmob releases results and dependencies that have no remaining readers. Temporary reads alone never start an external subscription.

### Keep a result between independent reads

Outside a batch, separate reads with no subscribers evaluate independently. Use `@computed({ keepAlive: true })` or `computed(fn, { keepAlive: true })` to keep the same object between calls.

```ts
import { computed, observable } from '@xmob/core';

class Avatar {
  @observable accessor compact = false;

  @computed({ keepAlive: true })
  get images() {
    return { size: this.compact ? 64 : 128 };
  }
}

const avatar = new Avatar();
const first = avatar.images;
console.log(avatar.images === first); // true
avatar.compact = true;
console.log(avatar.images.size); // 64
```

`keepAlive` keeps the inputs subscribed after the last reader leaves. Prefer the default for short-lived views that read shared stores or external data sources.

[Server rendering](ssr.md#render-retries) and model preparation use a temporary cache even with `keepAlive`. React can discard a component model before subscribing. A retry or the first subscription can evaluate the getter again.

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

The [comparison functions](api/comparer.md) are also exported as `compareDefault`, `compareIdentity`, `compareShallow` and `compareStructural`. Use `computed.struct` for a structurally compared class getter. Comparisons cost work, so use them when they avoid a more expensive update.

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

The setter runs inside an action. Keep writes out of the getter. Reading the same computed recursively throws [`Circular computed` (xmob 3)](errors/3.md). A write without a setter throws [`No setter` (xmob 4)](errors/4.md). For an external side effect, use a [reaction](reactions.md).
