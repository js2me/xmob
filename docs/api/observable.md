# observable

`observable(value)` creates an observable object or collection. For a primitive such as a number, it returns a `box`. Here `autorun` recalculates the total when the price or quantity changes.

```ts
import { autorun, observable } from '@xmob/core';

const order = observable({ price: 5, quantity: 2 });
const stop = autorun(() => {
  console.log(order.price * order.quantity);
}); // 10

order.quantity = 3; // 15
stop();
```

## What you get back {#signatures-and-return-values}

- `observable(record, annotations?, options?)` creates a new [observable object](#observable-object) with the same TypeScript type as the input.
- `observable(array, options?)` returns an `IObservableArray<T>`. For a readonly array, call [`observable.array`](observable-array.md) directly.
- `observable(map, options?)` returns an `ObservableMap<K, V>`. To start from an object or an iterable of pairs, use [`observable.map`](observable-map.md).
- `observable(set, options?)` returns an `ObservableSet<T>`. To start from any iterable, use [`observable.set`](observable-set.md).
- `observable(primitive, options?)` returns an `IObservableValue<T>`. Read it with `get()` and write with `set(value)`. Use [`observable.box`](observable-box.md) to wrap any value this way.

If the value is already observable, you get it back unchanged. You also get back the same instance of a user-defined class. To track its fields, call [`makeAutoObservable`](make-auto-observable.md) or [`makeObservable`](make-observable.md) in the constructor.

## observable.object

`observable.object(props, annotations?, options?)` works like `observable({ ... })`. Both create an object and infer observable fields, [computed getters](computed.md), [automatic actions](make-auto-observable.md#inference) and [flows](flow.md). Make changes on the returned object. Writes to the original record bypass xmob.

If you don’t know the keys in advance, start with `const filters = observable<Record<string, string>>({})`. Reading [`filters.owner` before its first assignment](/collections.md#dynamic-fields) subscribes the reaction to its creation. Use `'owner' in filters` to track whether the key exists and `Object.keys(filters)` to track the list of keys. For object keys, use [`observable.map`](observable-map.md).

## Choose how to track each field {#annotations}

For a plain object, pass an `AnnotationsMap<T>` as the second argument. Use the field names as keys.

### observable.deep

`observable` and `observable.deep` track replacement of the field and recursively convert nested objects, arrays, maps and sets. Inferred fields use deep conversion by default.

In the [`review` store](/stores.md#start-with-a-plain-object), a reaction that reads only `review.owner.name` runs when the name changes or you replace `owner`. Changing `review.done` won’t trigger it.

### observable.ref

Keep the value exactly as supplied and track when the field gets a different one. This works well for an external client or a snapshot you replace as a whole. If the value is already observable, reads of its fields can still create subscriptions.

### observable.shallow

xmob tracks the collection and keeps the original item references. A reaction can track new rows in the observable array `table.rows`. Changing `row.id` on a plain row won’t trigger it.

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

On assignment xmob [compares the contents](comparer.md). If they match, the field keeps its previous value. xmob stores the new value as supplied, so treat it as immutable and assign a fresh snapshot for each change.

### Skip a field or use decorators {#excluded-fields-and-decorators}

Mark a member `false` to skip it. With [standard decorators](/stores.md#standard-decorators), write `@observable accessor count = 0`. The named forms `observableDeep`, `observableRef`, `observableShallow` and `observableStruct` work as decorators and as entries in an annotation map.

## Options

For objects, `CreateObservableOptions` goes after the annotations, as in `observable(props, {}, { deep: false })`. For collections and [boxes](observable-box.md), options come second.

| Option     | Effect                                                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `deep`     | Defaults to `true`. Set to `false` to keep the original references inside the container.                                             |
| `equals`   | Compares the old and new values of a field or box. Defaults to `Object.is`. Collections have their own rules for changes to entries. |
| `autoBind` | Set to `true` to bind methods and generators to the new object. Defaults to `false`.                                                 |
| `name`     | Labels the object in [DevTools](/devtools.md).                                                                                       |

Deep conversion requires data without cycles. If a library gives you an object with circular references, store it in an `observable.ref` field. Use [`toJS`](to-js.md) to take a snapshot of observable data.
