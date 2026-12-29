# configure

`configure({ enforceActions? }): void` задає, коли в режимі розробки попереджати про записи поза [діями](action.md). Налаштування спільне для всіх сховищ одного середовища виконання.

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

| Значення     | Коли xmob попереджає                                                             |
| ------------ | -------------------------------------------------------------------------------- |
| `'never'`    | Без попереджень. Це типове значення.                                             |
| `'observed'` | Запис поза дією змінює значення з підписниками.                                  |
| `'always'`   | Запис поза дією змінює будь-яке спостережуване значення, навіть без підписників. |

Запис однаково відбудеться. У робочій збірці перевірки пропускаються. Передача `{}` зберігає поточне налаштування, тому після тесту явно відновіть попереднє значення.

Обгорніть багаторазову функцію в [`action`](action.md) або виконайте разове оновлення через [`runInAction`](run-in-action.md). Сама [`transaction`](transaction.md) не вимикає попереджень.
