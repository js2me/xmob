# observable

`observable(value)` позволяет следить за изменениями в объекте или коллекции. Для примитива функция возвращает `box`. В примере `autorun` читает и цену, и количество. Стоит изменить любое из этих полей, и сумма пересчитается.

```ts
import { autorun, observable } from '@xmob/core';

const order = observable({ price: 5, quantity: 2 });
const stop = autorun(() => {
  console.log(order.price * order.quantity);
}); // 10

order.quantity = 3; // 15
stop();
```

## Что вернёт observable {#signatures-and-return-values}

- `observable(record, annotations?, options?)` создаёт новый [наблюдаемый объект](#observable-object). Для TypeScript его тип остаётся тем же.
- `observable(array, options?)` возвращает `IObservableArray<T>`. Для массива с типом `readonly` вызовите [`observable.array`](observable-array.md) напрямую.
- `observable(map, options?)` возвращает `ObservableMap<K, V>`. Если у вас объект или последовательность пар ключей и значений, используйте [`observable.map`](observable-map.md).
- `observable(set, options?)` возвращает `ObservableSet<T>`. Функция [`observable.set`](observable-set.md) также принимает любой итерируемый объект.
- `observable(primitive, options?)` возвращает `IObservableValue<T>` с методами `get()` для чтения и `set(value)` для записи. Через [`observable.box`](observable-box.md) так можно обернуть любое значение.

Если значение уже наблюдаемое, `observable` вернёт его без изменений. Экземпляр вашего класса тоже останется тем же. Чтобы следить за его полями, вызовите в конструкторе [`makeAutoObservable`](make-auto-observable.md) или [`makeObservable`](make-observable.md).

## observable.object

`observable.object(props, annotations?, options?)` работает так же, как `observable({ ... })`. Оба вызова создают новый объект. xmob сам распознаёт наблюдаемые поля, [вычисляемые геттеры](computed.md), [действия](make-auto-observable.md#inference) и [генераторы `flow`](flow.md). Меняйте поля у полученного объекта. Записи в исходный объект xmob не увидит.

Если прочитать `order.discount` до появления поля, подписка сработает при его добавлении. Выражение `'discount' in order` отслеживает наличие поля, а `Object.keys(order)` — изменения списка ключей. Для ключей-объектов подойдёт [`observable.map`](observable-map.md).

## Что отслеживать в каждом поле {#annotations}

Для обычного объекта передайте вторым аргументом `AnnotationsMap<T>`. Ключами в нём служат имена полей.

### observable.deep

`observable` и `observable.deep` отслеживают замену поля и рекурсивно преобразуют вложенные обычные объекты, массивы, Map и Set. Если функция читает только `order.customer.name`, изменение `order.customer.email` её не затронет. По умолчанию xmob обрабатывает поля данных именно так.

### observable.ref

xmob хранит переданное значение как есть и следит за его заменой. Это удобно для стороннего клиента или снимка данных, который вы обновляете целиком. Если объект уже наблюдаемый, чтение его полей по-прежнему создаёт подписки.

### observable.shallow

xmob отслеживает изменения самой коллекции и оставляет её элементы как есть. В примере можно подписаться на длину `table.rows`. Элемент массива и выбранная строка по-прежнему ссылаются на исходный объект.

```ts
import { isObservable, observable } from '@xmob/core';

const row = { id: 1 };
const table = observable(
  { rows: [row], selection: row },
  { rows: observable.shallow, selection: observable.ref },
);

console.log(isObservable(table.rows)); // true
console.log(table.rows[0] === row, table.selection === row); // true true
```

### observable.struct

При записи xmob [сравнивает содержимое](comparer.md). Если оно совпадает, в поле остаётся прежнее значение. Новое значение хранится без преобразования. Чтобы сообщить об изменении, присвойте полю новый снимок данных.

### Как пропустить поле или применить декоратор {#excluded-fields-and-decorators}

Укажите `false` для поля или метода, который нужно пропустить. Со [стандартными декораторами](/ru/stores.md#standard-decorators) можно написать `@observable accessor count = 0`. Формы `observableDeep`, `observableRef`, `observableShallow` и `observableStruct` работают и как декораторы, и как аннотации.

## Параметры {#options}

Для объектов указывайте `CreateObservableOptions` после аннотаций, например `observable(props, {}, { deep: false })`. Для коллекций и [`box`](observable-box.md) параметры идут вторым аргументом.

| Параметр   | Назначение                                                                                                                                |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `deep`     | При `false` вложенные значения сохраняют исходные ссылки. По умолчанию `true`.                                                            |
| `equals`   | Сравнивает старое и новое значения поля или `box`. По умолчанию используется `Object.is`. Для элементов коллекций действуют свои правила. |
| `autoBind` | При `true` привязывает методы и генераторы к новому объекту. По умолчанию `false`.                                                        |
| `name`     | Имя объекта в [DevTools](/ru/devtools.md).                                                                                                |

Для глубокого преобразования нужны данные без циклических ссылок. Если библиотека возвращает объект с такими ссылками, храните его в поле с `observable.ref`. Получить снимок наблюдаемых данных можно через [`toJS`](to-js.md).
