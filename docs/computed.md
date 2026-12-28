# Computed values

To decide when to show “No files”, check `files.length === 0`. A separate flag would need updating every time the list changed. A [computed value](api/computed.md) tracks the fields it reads and runs the calculation on demand.

## Why two removals produce one update {#derive-a-value}

```ts
import { autorun, computed, observable } from '@xmob/core';

const files = observable.array(['one.ts', 'two.ts']);
const empty = computed(() => files.length === 0);
const stop = autorun(() => console.log(empty.get()));

files.pop(); // still false
files.pop(); // true
stop();
```

`autorun` prints `false` at startup. Removing the first file leaves one in the list, so `empty` is still `false` and the console stays quiet. Removing the last file changes `empty` to `true`. In a class, [`makeAutoObservable`](stores.md#give-a-class-behavior) gives getters this behavior automatically.

## When reads share a cached result {#when-the-cache-is-shared}

Within an [action or transaction](actions.md#batch-writes), two reads of the same computed value can return the same object, even with no subscribers. Nested actions share that cache. Change an input and the next read checks the result again.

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

In the example, the first two reads share an object with `size: 128`. After `compact.set(true)` you get a new one with `size: 64`. This also works for `@computed` and getters set up by `makeAutoObservable`. One getter can read another twice and reuse its result during that calculation.

A component or reaction keeps the result cached while it subscribes to it. Once the outermost action or transaction ends, xmob releases unused results and dependencies. A temporary read alone won’t open a subscription to an external source.

### Caching without subscribers {#keep-a-result-between-independent-reads}

Outside a batch, each independent read can run the calculation again if nobody subscribes to it. To keep the result between calls, pass `{ keepAlive: true }` to `computed(fn, options)` or to the `@computed` decorator.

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

With `keepAlive` the getter stays subscribed to its inputs after the last component goes away. A short-lived component that reads a shared store or an external source usually benefits from the default cleanup.

The cache used during [server rendering](ssr.md#render-retries) and model preparation is temporary even with `keepAlive`. React can discard a render before subscribing, so a retry or the first real subscription may run the getter again.

## Comparing the contents of an array {#compare-results}

```ts
import { comparer, computed, observable } from '@xmob/core';

const files = observable.array(['one.ts', 'diagram.png']);
const sources = computed(() => files.filter((name) => name.endsWith('.ts')), {
  equals: comparer.shallow,
});
console.log(sources.get());
```

`filter` creates a new array every time. Add a PNG file and the list of TypeScript files still has exactly the same names in the same order. `comparer.shallow` lets subscribers skip that update.

| Comparer              | What counts as equal            |
| --------------------- | ------------------------------- |
| `comparer.default`    | `Object.is`                     |
| `comparer.identity`   | The values pass `===`           |
| `comparer.shallow`    | Entries match one level down    |
| `comparer.structural` | Nested values match recursively |

You can import the [comparers](api/comparer.md) individually as `compareDefault`, `compareIdentity`, `compareShallow` and `compareStructural`. For a class getter, `computed.struct` selects structural comparison. On large objects, check whether walking the data costs more than the update you’re trying to skip.

## A setter that converts units {#write-through-a-computed-value}

```ts
import { computed, observable } from '@xmob/core';

const bytes = observable.box(1024);
const kib = computed(() => bytes.get() / 1024, {
  set: (next: number) => bytes.set(next * 1024),
});

kib.set(2);
console.log(bytes.get()); // 2048
```

Reading `kib` converts bytes to KiB. Writing `2` converts back to `2048` bytes. The setter runs as an action. Keep the getter free of writes and use a [reaction](reactions.md) for work such as saving to disk.

A getter that reads itself causes [xmob 3](errors/3.md). Calling `set` without a setter causes [xmob 4](errors/4.md).
