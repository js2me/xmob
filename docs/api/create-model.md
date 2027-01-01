# createModel

`createModel(Model, initialProps, options?)` from `@xmob/core/model` lets you run a model in a test or supply your own renderer. It returns a `ModelScope`.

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

The first run of `autorun` prints `Review` because the title changed before `activate()`. The next update prints `Published`.

## Parameters

Pass the same model class as for [`component`](component.md#parameters-and-result), followed by the initial props. In `ModelOptions`, `injector` selects the parent injector and `providers` registers local dependencies before the model’s fields and constructor run. Use these options to provide test overrides.

By default, subscriptions and [`onMount`](component.md#lifetime) start when you create the model. With `deferred: true`, the constructor still runs immediately. Call `scope.injector.activate()` to start the subscriptions and run `onMount`.

## ModelScope

| Member          | Behavior                                                                           |
| --------------- | ---------------------------------------------------------------------------------- |
| `model`         | The same instance across prop updates.                                             |
| `injector`      | The model’s own [injector](create-injector.md).                                    |
| `update(props)` | Updates all props in one action. Keys you leave out are removed.                   |
| `destroy()`     | Aborts the signal, stops subscriptions and releases providers. Safe to call again. |

With [`component`](component.md), xmob closes the model’s injector on unmount. Here we created the model directly, so we call `scope.destroy()` at the end. The [discarded render test](/testing.md#test-preparation-and-activation) does this even for a model that never activated.
