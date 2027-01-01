# extendObservable

`extendObservable(target, props, annotations?, options?)` adds fields and methods to an existing object. It returns that object with the TypeScript type `T & P`, where `P` describes `props`.

```ts
import { extendObservable, isObservableProp } from '@xmob/core';

const user = { id: 42 };
const profile = extendObservable(user, { name: 'Ada' });

console.log(profile === user); // true
console.log(isObservableProp(profile, 'id')); // false
console.log(isObservableProp(profile, 'name')); // true
profile.name = 'Lin';
```

Both `user` and `profile` refer to the same object. xmob tracks the new `name` field and leaves `id` unchanged. Access the new fields through `profile` so TypeScript knows their types.

## Parameters

- `target` must allow new properties. Use the return value so TypeScript can see the new fields.
- Put new fields, getters and methods in `props`. By default, xmob [infers their annotations](make-auto-observable.md#inference).
- Choose annotations for the new members with `annotations` ([`AnnotationsMap<P>`](make-observable.md#annotations)). Pass [`CreateObservableOptions`](observable.md#options) as `options`.

## When a field already exists {#updating-an-existing-key}

Update an existing field directly with `profile.name = 'Lin'`. Passing an observable key to `extendObservable` throws [xmob 6](/errors/6.md). To subscribe before a key exists, use [`observable.object`](observable.md#observable-object) or [`observable.map`](observable-map.md).
