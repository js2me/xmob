# observable

`observable(value)` создаёт наблюдаемый объект или коллекцию. Для примитива, например числа, функция возвращает `box`. В примере `autorun` пересчитывает сумму при изменении цены или количества товара.

```ts
import { autorun, observable } from '@xmob/core';

const order = observable({ price: 5, quantity: 2 });
const stop = autorun(() => {
  console.log(order.price * order.quantity);
}); // 10

order.quantity = 3; // 15
stop();
```

## Что возвращает observable {#signatures-and-return-values}

- `observable(record, annotations?, options?)` создаёт новый [наблюдаемый объект](#observable-object). Для TypeScript тип объекта остаётся прежним.
- `observable(array, options?)` возвращает `IObservableArray<T>`. Если массив объявлен как `readonly`, передайте его в [`observable.array`](observable-array.md).
- `observable(map, options?)` возвращает `ObservableMap<K, V>`. Если у вас объект или последовательность пар «ключ — значение», используйте [`observable.map`](observable-map.md).
- `observable(set, options?)` возвращает `ObservableSet<T>`. Функция [`observable.set`](observable-set.md) также принимает любой итерируемый объект.
- `observable(primitive, options?)` возвращает `IObservableValue<T>` с методами `get()` для чтения и `set(value)` для записи. В [`observable.box`](observable-box.md) можно хранить любое значение.

Если значение уже наблюдаемое, `observable` вернёт его без изменений. Экземпляр вашего класса тоже останется тем же. Чтобы следить за его полями, вызовите в конструкторе [`makeAutoObservable`](make-auto-observable.md) или [`makeObservable`](make-observable.md).

## observable.object

Вызовы `observable.object(props, annotations?, options?)` и `observable({ ... })` создают новый объект. xmob автоматически распознаёт наблюдаемые поля, [вычисляемые геттеры](computed.md), [действия](make-auto-observable.md#inference) и [генераторы `flow`](flow.md). Меняйте поля полученного объекта. Изменения в исходном объекте xmob не отслеживает.

Если вы заранее не знаете имена полей, создайте объект через `const filters = observable<Record<string, string>>({})`. Реакция, которая читает [`filters.owner` до первого присваивания](/ru/collections.md#dynamic-fields), сработает при добавлении поля. Выражение `'owner' in filters` отслеживает наличие поля, а `Object.keys(filters)` — список ключей. Если ключами служат объекты, используйте [`observable.map`](observable-map.md).

## Что отслеживать в каждом поле {#annotations}

Вторым аргументом передайте объект типа `AnnotationsMap<T>`, в котором каждому имени поля соответствует аннотация.

### observable.deep

Аннотации `observable` и `observable.deep` отслеживают замену значения поля и делают наблюдаемыми вложенные обычные объекты, массивы, Map и Set. Так xmob работает по умолчанию.

Например, в [хранилище `review`](/ru/stores.md#start-with-a-plain-object) реакция может прочитать только `review.owner.name`. Тогда она сработает при изменении имени или замене объекта `owner`. Изменение счётчика `review.done` её не запустит.

### observable.ref

xmob отслеживает замену значения поля и сохраняет исходную ссылку на объект. Это удобно для клиента сторонней библиотеки или снимка данных, который вы обновляете целиком. Если объект уже наблюдаемый, чтение его полей по-прежнему создаёт подписки.

### observable.shallow

xmob отслеживает замену коллекции и изменения её состава, сохраняя исходные ссылки на элементы. В примере `table.rows` — наблюдаемый массив. Реакция может отследить добавление строки, но изменение `row.id` её не запустит.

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

При присваивании xmob [сравнивает значения по содержимому](comparer.md). Если они равны, в поле остаётся прежнее значение. Иначе xmob сохраняет новый объект без преобразования и уведомляет подписчиков.

Каждый раз присваивайте полю новый снимок данных. Если изменить объект и передать ту же ссылку, xmob не обнаружит изменений.

### Как пропустить поле или применить декоратор {#excluded-fields-and-decorators}

Чтобы xmob пропустил поле или метод, укажите для него `false`. В классе можно применить [стандартный декоратор](/ru/stores.md#standard-decorators), например `@observable accessor count = 0`. Имена `observableDeep`, `observableRef`, `observableShallow` и `observableStruct` подходят и для декораторов, и для аннотаций.

## Параметры {#options}

Для объектов укажите параметры типа `CreateObservableOptions` после аннотаций, например `observable(props, {}, { deep: false })`. Для коллекций и [`box`](observable-box.md) параметры идут вторым аргументом.

| Параметр   | Назначение                                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deep`     | При `false` xmob сохраняет ссылки на вложенные объекты и коллекции. По умолчанию `true`.                                                                |
| `equals`   | Сравнивает прежнее и новое значения поля или `box`. По умолчанию xmob использует `Object.is`. На сравнение элементов коллекций этот параметр не влияет. |
| `autoBind` | При `true` xmob привязывает автоматически распознанные методы и генераторы к новому объекту. По умолчанию `false`.                                      |
| `name`     | Задаёт имя объекта в [DevTools](/ru/devtools.md).                                                                                                       |

Если в данных есть циклические ссылки, храните их в поле с `observable.ref`, чтобы избежать рекурсивного преобразования. Для создания снимка наблюдаемых данных используйте [`toJS`](to-js.md).
