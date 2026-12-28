# createModel

`createModel(Model, initialProps, options?)` from `@xmob/core/model` constructs a model without a renderer. Use it in tests and custom hosts.

```ts
import { autorun } from '@xmob/core';
import { createModel } from '@xmob/core/model';

class DocumentTitle {
  constructor(readonly props: { title: string }) {
    autorun(() => console.log(props.title));
  }
}

const scope = createModel(DocumentTitle, { title: 'Draft' }, { deferred: true });
scope.update({ title: 'Review' });
scope.injector.activate(); // Review
scope.update({ title: 'Published' }); // Published
scope.destroy();
```

## Parameters

The model class and options match [`component`](component.md#parameters-and-result). Supply the initial props as the second argument. `providers` adds local registrations, and `injector` selects a parent.

By default, subscriptions and `onMount` start during setup. Pass `deferred: true` to construct the model and wait for `scope.injector.activate()` before starting that work. Call `destroy()` even if the host discards the model before activation.

## ModelScope

| Member          | Behavior                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------- |
| `model`         | The instance. Prop updates preserve it.                                                      |
| `injector`      | The model's own [injection scope](create-injector.md).                                       |
| `update(props)` | Apply the next complete props object in one action and remove omitted keys.                  |
| `destroy()`     | Abort the scope's signal, stop subscriptions and release providers. Repeated calls are safe. |

See [testing preparation and activation](/testing.md#test-preparation-and-activation) for assertions about startup and cleanup.
