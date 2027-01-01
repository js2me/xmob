# makeAutoObservable

`makeAutoObservable(target, overrides?, options?)` sets up tracking on an existing object and returns that same object. Call it once the fields are initialized.

```ts
import { makeAutoObservable } from '@xmob/core';

class Cart {
  items: string[] = [];
  client = new AbortController();

  constructor() {
    makeAutoObservable(this, { client: false }, { autoBind: true });
  }

  get count() {
    return this.items.length;
  }

  add(name: string) {
    this.items.push(name);
  }
}

const cart = new Cart();
const add = cart.add;
add('Tea');
console.log(cart.count); // 1
```

The `client: false` override excludes `client` from tracking. With `autoBind: true`, `this` still refers to `cart` when you call `add('Tea')`.

## How xmob treats each member {#inference}

xmob checks the object’s own properties, then walks up the prototype chain.

| Member                   | What xmob does                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------- |
| Data field               | Makes it [observable](observable.md), including nested data by default.                              |
| Getter                   | Creates a [computed value](computed.md). If the getter has a setter, it runs as an action.           |
| Method or function field | Keeps tracking reads when called by a tracked function. Otherwise it runs as an [action](action.md). |
| Synchronous generator    | Wraps it in a [flow](flow.md) that returns a cancellable promise.                                    |

For example, if a computed getter calls an inferred method, the getter also depends on the fields the method reads. To exclude those reads, mark the method `action` explicitly.

By default, xmob tracks changes to fields that hold functions. If you replace `row.render`, `autorun(() => row.render())` runs again and tracks the fields the new function reads. With `autoBind: true`, only the initial function is bound to the instance.

## Change the defaults {#overrides-and-options}

- In `overrides`, list only the exceptions in an [`AnnotationsMap<T>`](make-observable.md#annotations). Use `false` to skip a member or `observable.ref` to track replacement while keeping the original reference.
- In `options` ([`CreateObservableOptions`](observable.md#options)), use `autoBind: true` to keep `this` in callbacks. With `deep: false`, inferred fields keep the values you assign without converting them.

Run `makeAutoObservable` while the object is still extensible, before `Object.seal` or `Object.freeze`. To choose each member yourself, use [`makeObservable`](make-observable.md). For keys you’ll add and remove later, start with [`observable.object`](observable.md#observable-object).
