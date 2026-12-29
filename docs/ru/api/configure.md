# configure

`configure({ enforceActions? }): void` задаёт, когда в режиме разработки предупреждать о записях вне [действия](action.md). Настройка общая для всех хранилищ, которые используют один экземпляр xmob.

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

| Значение     | Когда xmob выводит предупреждение                                       |
| ------------ | ----------------------------------------------------------------------- |
| `'never'`    | Предупреждений нет. Так xmob работает по умолчанию.                     |
| `'observed'` | Вне действия меняется значение, у которого есть подписчики.             |
| `'always'`   | Вне действия меняется любое наблюдаемое значение, даже без подписчиков. |

Даже при предупреждении запись пройдёт. В продакшене проверок нет. Вызов `configure({})` оставляет текущее значение, поэтому после теста явно верните прежнюю настройку.

Для повторных вызовов оберните функцию в [`action`](action.md), для разового обновления используйте [`runInAction`](run-in-action.md). Сама по себе [`transaction`](transaction.md) предупреждения не отключает.
