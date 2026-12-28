# observable.set

`observable.set<T>(initial?, options?)` создаёт `ObservableSet<T>`. Можно передать любой итерируемый объект (`IObservableSetInitialValues<T>`) или начать с пустого множества. Каждый элемент встречается только один раз. Повторное добавление `'a'` не изменит выбор.

```ts
import { autorun, observable } from '@xmob/core';

const selected = observable.set(['a']);
const stop = autorun(() => console.log([...selected].join(', '))); // a

selected.add('a'); // already present
selected.add('b'); // a, b
selected.replace(['b', 'c']); // b, c
stop();
```

## Когда срабатывает подписка {#methods-and-tracking}

`ObservableSet` наследует обычные методы `Set`, включая `add`, `delete` и `clear`. Чтобы заменить всё выделение за одно действие, вызовите `replace(iterable)`. Метод вернёт то же множество.

`has(value)`, `size` и перебор элементов создают подписку на всё множество. Если добавить `'b'`, функция с `selected.has('a')` может выполниться снова. Для подписок на отдельные ключи подойдёт [`observable.map`](observable-map.md).

## Как найти объект по ссылке {#object-identity}

При добавлении обычного объекта xmob может сохранить его наблюдаемую копию. Тогда `rows.has(row)` не найдёт оригинал. Храните идентификаторы или передайте `{ deep: false }`, чтобы сохранить исходные объекты.

```ts
import { observable } from '@xmob/core';

const row = { id: 1 };
const rows = observable.set([row], { deep: false });
console.log(rows.has(row)); // true
```
