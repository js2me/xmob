# configure

`configure({ enforceActions? }): void` controls development warnings for writes outside an [action](action.md). The setting is shared across stores in the same runtime.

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

| Value        | When xmob warns                                                                  |
| ------------ | -------------------------------------------------------------------------------- |
| `'never'`    | Never. This is the default.                                                      |
| `'observed'` | A write outside an action changes an observed value.                             |
| `'always'`   | A write outside an action changes any observable, including one without readers. |

Warnings leave the write in place. Production builds omit these checks. An empty options object leaves the current setting unchanged. Tests that change the setting should restore their previous policy explicitly.

Use [`action`](action.md) to wrap reusable mutations or [`runInAction`](run-in-action.md) for a single update. [`transaction`](transaction.md) alone keeps action checks enabled.
