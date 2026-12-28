# makeAutoObservable

`makeAutoObservable(target, overrides?, options?)` instruments an existing object and returns the same instance. Call it after initializing the fields you want xmob to find.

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

## Inference

xmob inspects the object's own properties and its prototype chain.

| Member                   | Inferred behavior                                                                                    |
| ------------------------ | ---------------------------------------------------------------------------------------------------- |
| Data field               | [Observable](observable.md) with deep conversion by default                                          |
| Getter                   | [Computed value](computed.md). A paired setter updates its inputs in an action.                      |
| Method or function field | Auto action. Calls from a tracked reader preserve tracking. Other calls run as [actions](action.md). |
| Synchronous generator    | [Flow](flow.md) returning a cancellable promise                                                      |

An auto action can read fields on behalf of a computed getter. To force a method's reads to be untracked, override it with `action`.

## Overrides and options

- `overrides` is an [`AnnotationsMap<T>`](make-observable.md#annotations). Omitted keys use inference. Use `false` to skip a member or `observable.ref` to preserve an external value's identity.
- `options` accepts [`CreateObservableOptions`](observable.md#options). Set `autoBind: true` to keep `this` in callbacks. Set `deep: false` to leave values in inferred fields as supplied.

The target must be extensible. Call this before sealing or freezing the object. For a fixed list of members, use [`makeObservable`](make-observable.md). For a record whose keys change at runtime, create an [observable object](observable.md#observable-object).
