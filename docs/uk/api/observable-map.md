# observable.map

`observable.map<K, V>(initial?, options?)` створює `ObservableMap<K, V>`. Почніть із порожньої Map або передайте об’єкт із рядковими ключами чи ітеровану послідовність пар ключ-значення (`IObservableMapInitialValues<K, V>`).

На ключ можна підписатися ще до його появи. У прикладі `autorun` виводить кількість чаю. Додавання кави та зміна порядку записів не запускають цю реакцію.

```ts
import { autorun, observable } from '@xmob/core';

const stock = observable.map<string, number>();
const stop = autorun(() => console.log(stock.get('tea'))); // undefined

stock.set('coffee', 4); // no output
stock.merge({ tea: 3 }); // 3
stock.replace({ tea: 3, coffee: 4 }); // only the order changed
stock.delete('tea'); // undefined
stop();
```

## Що відстежує кожне читання {#methods-and-dependencies}

`ObservableMap` розширює `Map` і зберігає початкові ключі. Типово xmob [рекурсивно перетворює значення](observable.md#options). Щоб і значення залишилися початковими, передайте `{ deep: false }`.

| Що читає `autorun`                          | Коли він запускається повторно                            |
| ------------------------------------------- | --------------------------------------------------------- |
| `get(key)`                                  | Значення за цим ключем з’являється, змінюється чи зникає. |
| `has(key)`                                  | Ключ з’являється або зникає.                              |
| `size`, `keys()`                            | Змінюється набір ключів або їхній порядок.                |
| `values()`, `entries()`, `forEach`, перебір | Змінюється запис або порядок перебору.                    |

## merge та replace {#merge-and-replace}

- Для часткового оновлення використовуйте `merge(input)`. Метод додає нові ключі й оновлює передані. Решта залишаються без змін.
- Для повного списку викличте `replace(input)`. Метод видаляє ключі, яких немає в `input`, і переймає порядок перебору вхідних даних.

Обидва методи приймають ті самі дані, що й `observable.map`, групують записи й повертають ту саму Map. Якщо потрібна лише множина значень, дивіться [`observable.set`](observable-set.md).
