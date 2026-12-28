# extendObservable

`extendObservable(target, props, annotations?, options?)` adds members to an existing object. It returns the same target typed as `T & P`, where `P` is the shape of `props`.

```ts
import { extendObservable, isObservableProp } from '@xmob/core';

const user = { id: 42 };
const profile = extendObservable(user, { name: 'Ada' });

console.log(profile === user); // true
console.log(isObservableProp(profile, 'id')); // false
console.log(isObservableProp(profile, 'name')); // true
profile.name = 'Lin';
```

## Parameters

- `target` must be extensible. Keep the return value to access the added properties in TypeScript.
- `props` supplies the new fields, getters and methods. xmob applies [automatic inference](make-auto-observable.md#inference) to these members.
- `annotations` is an [`AnnotationsMap<P>`](make-observable.md#annotations) for the new members. `options` accepts [`CreateObservableOptions`](observable.md#options).

## Updating an existing key

Adding an already observable property throws [xmob 6](/errors/6.md). Assign to that field directly. To subscribe to a missing key before it exists, start with [`observable.object`](observable.md#observable-object) or [`observable.map`](observable-map.md).
