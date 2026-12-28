# configure

`configure({ enforceActions? }): void` tells xmob when to warn about writes outside an [action](action.md) during development. All stores in the same runtime share the setting.

```ts
import { configure, observable, runInAction } from '@xmob/core';

const count = observable.box(0);
configure({ enforceActions: 'always' });
try {
  runInAction(() => count.set(1));
  console.log(count.get()); // 1
} finally {
  configure({ enforceActions: 'never' });
}
```

## enforceActions

| Value        | When xmob warns                                                                       |
| ------------ | ------------------------------------------------------------------------------------- |
| `'never'`    | No warnings. This is the default.                                                     |
| `'observed'` | A write outside an action changes a value with subscribers.                           |
| `'always'`   | A write outside an action changes any observable value, even one with no subscribers. |

The write still goes through. Production builds skip the checks. Passing `{}` keeps the current setting, so restore the old value explicitly after a test. The example uses `finally` to restore the default.

Wrap a reusable function with [`action`](action.md) or make a one-off update with [`runInAction`](run-in-action.md). A [`transaction`](transaction.md) on its own still allows warnings.
