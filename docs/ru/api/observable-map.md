# observable.map

`observable.map<K, V>(initial?, options?)` создаёт `ObservableMap<K, V>`. Можно начать с пустой Map или передать объект со строковыми ключами либо последовательность пар «ключ — значение» (`IObservableMapInitialValues<K, V>`).

В примере `stock.get('tea')` создаёт подписку ещё до появления ключа. Добавление кофе ничего не выведет. Когда появится чай, в консоли будет `3`, а после удаления — `undefined`.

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

## За чем следят методы Map {#methods-and-dependencies}

`ObservableMap` наследует методы `Map` и сохраняет исходные ключи. Значения по умолчанию [преобразуются рекурсивно](observable.md#options). Чтобы сохранить и их без изменений, укажите `{ deep: false }`.

| Что читает функция                              | Когда она запустится снова                              |
| ----------------------------------------------- | ------------------------------------------------------- |
| `get(key)`                                      | По этому ключу добавили, заменили или удалили значение. |
| `has(key)`                                      | Ключ появился или исчез.                                |
| `size`, `keys()`                                | Изменился набор ключей или их порядок.                  |
| `values()`, `entries()`, `forEach`, перебор Map | Изменились записи или порядок их обхода.                |

## merge и replace {#merge-and-replace}

- Передайте в `merge(input)` только изменения. Метод добавит новые ключи, обновит указанные значения и сохранит остальные записи.
- Передайте в `replace(input)` полный список. Метод удалит ключи, которых в нём нет, и расставит записи в новом порядке.

Оба метода принимают те же данные, что и `observable.map`, объединяют изменения и возвращают ту же Map. В примере `replace` меняет только порядок ключей. Подписчики `get('tea')` и `has('tea')` на это не реагируют. Если достаточно хранить множество значений, используйте [`observable.set`](observable-set.md).
