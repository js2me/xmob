# createModel

`createModel(Model, initialProps, options?)` from `@xmob/core/model` lets you run a model in a test or supply your own renderer.

Use `deferred: true` to test what happens when props change before the first render commits.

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

Pass the same model class you would use with [`component`](component.md#parameters-and-result), followed by the initial props. Use `ModelOptions` to override dependencies for one instance. The `injector` option takes precedence over `static injector`. If both lists register the same token, the entry in `providers` takes precedence over the one in `static providers`.

By default, subscriptions and `onMount` start as you create the model. With `deferred: true`, the constructor still runs immediately. Call `scope.injector.activate()` to start the subscriptions and `onMount`. Always call `destroy()` when you’re done, even if you skipped activation.

## ModelScope

| Member          | Behavior                                                                           |
| --------------- | ---------------------------------------------------------------------------------- |
| `model`         | The same instance across prop updates.                                             |
| `injector`      | The model’s own [injector](create-injector.md).                                    |
| `update(props)` | Updates all props in one action. Keys you leave out are removed.                   |
| `destroy()`     | Aborts the signal, stops subscriptions and releases providers. Safe to call again. |

See [how to test a discarded render](/testing.md#test-preparation-and-activation) to check which callbacks run before and after activation.
