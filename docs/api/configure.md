# configure

In development, xmob can warn you with `Use action` when you change an observable directly. Production builds skip this check.

```ts
import { configure, observable, runInAction } from '@xmob/core';

const count = observable.box(0);
configure({ enforceActions: 'always' });
try {
  count.set(1);
  console.log(count.get()); // 1

  runInAction(() => count.set(2));
  console.log(count.get()); // 2
} finally {
  configure({ enforceActions: 'never' });
}
```

After `count.set(1)`, the console shows `Use action` and `count.get()` returns `1`. The [`runInAction`](run-in-action.md) call sets the counter to `2` without a warning.

Replace `runInAction` with [`transaction`](transaction.md) and you’ll see a second warning. A transaction delays reactions while xmob still checks each write.

## enforceActions

`configure(options): void` accepts an object with one optional field, `enforceActions`.

| Value        | When xmob warns                                                                       |
| ------------ | ------------------------------------------------------------------------------------- |
| `'never'`    | No warnings. This is the default.                                                     |
| `'observed'` | A write outside an action changes a value with subscribers.                           |
| `'always'`   | A write outside an action changes any observable value, even one with no subscribers. |

Use `runInAction` for a one-off change. To increment the counter on each click, wrap the event handler with [`action`](action.md).

All stores using the same copy of xmob share this setting. Calling `configure({})` keeps its current value.

If a test changes the setting, restore the previous value in `finally`. Use `'never'` as shown above only if warnings were off before the test.
