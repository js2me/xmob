# observable.set

`observable.set<T>(initial?, options?)` создаёт наблюдаемое множество `ObservableSet<T>`. Передайте любой итерируемый объект (тип `IObservableSetInitialValues<T>`) или начните с пустого множества.

```ts
import { autorun, observable } from '@xmob/core';

const selected = observable.set(['a']);
const stop = autorun(() => console.log([...selected].join(', '))); // a

selected.add('a'); // такой элемент уже есть
selected.add('b'); // a, b
selected.replace(['b', 'c']); // b, c
stop();
```

## Когда запускается реакция {#methods-and-tracking}

`ObservableSet` поддерживает методы `Set`, включая `add`, `delete` и `clear`. Повторное добавление `'a'` не запускает реакцию.

Метод `replace(iterable)` за одно действие очищает множество и добавляет элементы заново. Он возвращает то же множество. В примере `autorun` выводит `b, c` один раз. Если снова вызвать `selected.replace(['b', 'c'])`, реакция ещё раз выведет `b, c`, хотя состав множества останется прежним.

Вызов `has(value)`, чтение `size` и перебор элементов подписывают реакцию на всё множество. Даже если `autorun` проверяет только `selected.has('a')`, добавление `'b'` запустит его снова. Для подписки на отдельные ключи подойдёт [`observable.map`](observable-map.md).

## Как найти объект по ссылке {#object-identity}

По умолчанию для обычного объекта xmob создаёт наблюдаемую копию, поэтому `rows.has(row)` с исходной ссылкой возвращает `false`. Чтобы сохранять исходные ссылки, укажите `{ deep: false }`. Можно также хранить в Set только идентификаторы.

```ts
import { observable } from '@xmob/core';

const row = { id: 1 };
const rows = observable.set([row], { deep: false });
console.log(rows.has(row)); // true
```
