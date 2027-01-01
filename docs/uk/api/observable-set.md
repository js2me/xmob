# observable.set

`observable.set<T>(initial?, options?)` створює `ObservableSet<T>`. Можна передати будь-яку ітеровану послідовність (`IObservableSetInitialValues<T>`) або почати з порожньої множини.

```ts
import { autorun, observable } from '@xmob/core';

const selected = observable.set(['a']);
const stop = autorun(() => console.log([...selected].join(', '))); // a

selected.add('a'); // already present
selected.add('b'); // a, b
selected.replace(['b', 'c']); // b, c
stop();
```

## Які зміни спричиняють оновлення {#methods-and-tracking}

`ObservableSet` підтримує методи `Set`, зокрема `add`, `delete` і `clear`. Повторне додавання `'a'` не запускає реакцію.

Метод `replace(iterable)` за одну дію очищає множину й додає елементи заново. Він повертає ту саму множину. У прикладі `autorun` виводить `b, c` один раз. Якщо знову викликати `selected.replace(['b', 'c'])`, реакція ще раз виведе `b, c`, хоча склад множини не зміниться.

Виклик `has(value)`, читання `size` і перебір елементів підписують реакцію на всю множину. Навіть якщо `autorun` перевіряє лише `selected.has('a')`, додавання `'b'` запустить його знову. Для підписки на окремі ключі використовуйте [`observable.map`](observable-map.md).

## Пошук об’єкта за посиланням {#object-identity}

За замовчуванням xmob створює спостережувану копію звичайного об’єкта, тому `rows.has(row)` з початковим посиланням повертає `false`. Щоб зберегти початкові посилання, укажіть `{ deep: false }`. У Set можна також зберігати лише ідентифікатори.

```ts
import { observable } from '@xmob/core';

const row = { id: 1 };
const rows = observable.set([row], { deep: false });
console.log(rows.has(row)); // true
```
