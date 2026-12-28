# observable

`observable(value)` creates reactive state. Pass a record to track its properties, a collection to track its contents or a primitive to get a box.

```ts
import { autorun, observable } from '@xmob/core';

const order = observable({ price: 5, quantity: 2 });
const stop = autorun(() => {
  console.log(order.price * order.quantity);
}); // 10

order.quantity = 3; // 15
stop();
```

## Signatures and return values

- `observable(record, annotations?, options?)` returns a new [observable object](#observable-object) with the same TypeScript shape.
- `observable(array, options?)` returns an `IObservableArray<T>`. [`observable.array`](observable-array.md) also accepts readonly input.
- `observable(map, options?)` returns an `ObservableMap<K, V>`. [`observable.map`](observable-map.md) also accepts records and iterables of pairs.
- `observable(set, options?)` returns an `ObservableSet<T>`. [`observable.set`](observable-set.md) also accepts other iterables.
- `observable(primitive, options?)` returns an `IObservableValue<T>` with `get()` and `set(value)`. [`observable.box`](observable-box.md) can box any value.

Passing an existing observable returns it unchanged. Class instances also keep their identity. To instrument an instance, call [`makeAutoObservable`](make-auto-observable.md) or [`makeObservable`](make-observable.md) in its constructor.

## observable.object

`observable.object(props, annotations?, options?)` explicitly creates a new observable record. Like `observable({ ... })`, it infers observable fields, [computed getters](computed.md), [auto actions](make-auto-observable.md#inference) and [flows](flow.md). Changes to the original input bypass the new record.

Reading a missing key subscribes to its creation. The `in` operator tracks membership, and `Object.keys` tracks additions and removals. Use [`observable.map`](observable-map.md) for keys such as object references.

## Annotations

Pass an `AnnotationsMap<T>` as the **second** argument for a record. Each entry applies to one member.

### observable.deep

`observable` and `observable.deep` track field replacement and recursively convert plain objects, arrays, maps and sets. A reader subscribes to the nested properties it actually reads. This is the default for inferred data fields.

### observable.ref

Store the assigned value as supplied and track replacement. Use this for an external client or a plain snapshot that should retain its identity. If the supplied value is already observable, its own properties can still be tracked.

### observable.shallow

Convert the outer container and keep its items as supplied. A reader can follow an array's length or a map entry while the data inside each plain item stays unobserved.

```ts
import { isObservable, observable } from '@xmob/core';

const row = { id: 1 };
const table = observable(
  { rows: [row], selection: row },
  { rows: observable.shallow, selection: observable.ref },
);

console.log(isObservable(table.rows)); // true
console.log(table.rows[0] === row, table.selection === row); // true true
```

### observable.struct

Compare each assignment [structurally](comparer.md) and keep the previous value if the two are equal. The assigned value stays as supplied. Treat it as immutable and assign a new snapshot to publish a change.

### Excluded fields and decorators

Set an annotation to `false` to skip the member. For [standard decorators](/stores.md#standard-decorators), use `@observable accessor count = 0` or the named forms `observableDeep`, `observableRef`, `observableShallow` and `observableStruct`. They also work in annotation maps.

## Options

For objects, pass `CreateObservableOptions` **third**, as in `observable(props, {}, { deep: false })`. Collections and [boxes](observable-box.md) take options **second**.

| Option     | Effect                                                                                                         |
| ---------- | -------------------------------------------------------------------------------------------------------------- |
| `deep`     | Defaults to `true`. Set to `false` to keep nested values by reference while tracking changes to the container. |
| `equals`   | Compare successive box or field values. Defaults to `Object.is`. Collection mutations use their own rules.     |
| `autoBind` | Bind methods and generators to the new object. Defaults to `false`.                                            |
| `name`     | Give an object a label in [DevTools](/devtools.md).                                                            |

Deep conversion expects acyclic input. Use `observable.ref` for a cyclic object supplied by another library. To export a snapshot, use [`toJS`](to-js.md).
