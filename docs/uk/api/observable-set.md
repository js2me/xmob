# observable.set

`observable.set<T>(initial?, options?)` створює `ObservableSet<T>`. Можна передати будь-яку ітеровану послідовність (`IObservableSetInitialValues<T>`) або почати з порожньої множини. Елемент може трапитися лише раз. Повторне додавання `'a'` не змінює вибору.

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

`ObservableSet` розширює `Set`, тому `add`, `delete` й `clear` працюють як завжди. Щоб змінити весь вибір однією дією, викличте `replace(iterable)`. Метод повертає ту саму множину.

`has(value)`, `size` і перебір відстежують усю множину. Функція, яка перевіряє `selected.has('a')`, може запуститися знову після додавання `'b'`. Для окремої підписки на ключ використовуйте [`observable.map`](observable-map.md).

## Пошук об’єкта за посиланням {#object-identity}

За замовчуванням xmob може зберегти спостережувану копію звичайного об’єкта. Тоді `rows.has(row)` не знайде оригіналу. Зберігайте ідентифікатори або передайте `{ deep: false }` для збереження початкових об’єктів.

```ts
import { observable } from '@xmob/core';

const row = { id: 1 };
const rows = observable.set([row], { deep: false });
console.log(rows.has(row)); // true
```
