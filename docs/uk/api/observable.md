# observable

`observable(value)` створює спостережуваний об’єкт або колекцію. Для примітива, наприклад числа, функція повертає `box`. У прикладі `autorun` перераховує суму в разі зміни ціни чи кількості товару.

```ts
import { autorun, observable } from '@xmob/core';

const order = observable({ price: 5, quantity: 2 });
const stop = autorun(() => {
  console.log(order.price * order.quantity);
}); // 10

order.quantity = 3; // 15
stop();
```

## Що повертає функція {#signatures-and-return-values}

- `observable(record, annotations?, options?)` створює новий [спостережуваний об’єкт](#observable-object) із тим самим типом TypeScript, що й вхідний.
- `observable(array, options?)` повертає `IObservableArray<T>`. Якщо масив оголошено як `readonly`, передайте його в [`observable.array`](observable-array.md).
- `observable(map, options?)` повертає `ObservableMap<K, V>`. Для створення з об’єкта чи ітерованої послідовності пар використайте [`observable.map`](observable-map.md).
- `observable(set, options?)` повертає `ObservableSet<T>`. Для довільної ітерованої послідовності скористайтеся [`observable.set`](observable-set.md).
- `observable(primitive, options?)` повертає `IObservableValue<T>`. Читайте через `get()`, записуйте через `set(value)`. Щоб так само обгорнути довільне значення, використайте [`observable.box`](observable-box.md).

Уже спостережуване значення або екземпляр власного класу повертається без змін. Щоб відстежувати поля класу, викличте [`makeAutoObservable`](make-auto-observable.md) чи [`makeObservable`](make-observable.md) у конструкторі.

## observable.object

Виклики `observable.object(props, annotations?, options?)` і `observable({ ... })` створюють новий об’єкт. xmob автоматично розпізнає спостережувані поля, [обчислювані гетери](computed.md), [дії](make-auto-observable.md#inference) і [генератори `flow`](flow.md). Змінюйте поля отриманого об’єкта. Змін у початковому об’єкті xmob не відстежує.

Якщо ви заздалегідь не знаєте назв полів, створіть об’єкт через `const filters = observable<Record<string, string>>({})`. Реакція, яка читає [`filters.owner` до першого присвоєння](/uk/collections.md#dynamic-fields), спрацює під час додавання поля. Вираз `'owner' in filters` відстежує наявність поля, а `Object.keys(filters)` — список ключів. Якщо ключами слугують об’єкти, використовуйте [`observable.map`](observable-map.md).

## Як вибрати спосіб відстеження для кожного поля {#annotations}

Для звичайного об’єкта другим аргументом передайте `AnnotationsMap<T>`, де ключі — назви полів.

### observable.deep

`observable` і `observable.deep` відстежують заміну поля та рекурсивно перетворюють вкладені об’єкти, масиви, Map і Set. Для автоматично визначених полів даних глибоке перетворення ввімкнене за замовчуванням.

Наприклад, у [сховищі `review`](/uk/stores.md#start-with-a-plain-object) реакція може прочитати лише `review.owner.name`. Тоді вона спрацює в разі зміни імені чи заміни об’єкта `owner`. Зміна лічильника `review.done` її не запустить.

### observable.ref

Залишає значення без змін і відстежує його заміну. Це зручно для зовнішнього клієнта чи знімка, який замінюють повністю. Якщо значення вже спостережуване, читання його полів і далі може створювати підписки.

### observable.shallow

xmob відстежує заміну колекції та зміни її складу, зберігаючи початкові посилання на елементи. У прикладі `table.rows` — спостережуваний масив. Реакція може відстежити додавання рядка, але зміна `row.id` її не запустить.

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

Під час присвоєння xmob [порівнює вміст](comparer.md). За збігу поле зберігає попереднє значення. Нове значення зберігається як є, тому вважайте його незмінним і для кожної зміни присвоюйте новий знімок.

### Як пропустити поле або використати декоратори {#excluded-fields-and-decorators}

Позначте член класу як `false`, щоб його пропустити. Зі [стандартними декораторами](/uk/stores.md#standard-decorators) пишіть `@observable accessor count = 0`. Іменовані форми `observableDeep`, `observableRef`, `observableShallow` та `observableStruct` працюють і як декоратори, і як записи мапи анотацій.

## Параметри {#options}

Для об’єктів `CreateObservableOptions` передають після анотацій, як у `observable(props, {}, { deep: false })`. Для колекцій і [контейнерів box](observable-box.md) параметри йдуть другим аргументом.

| Параметр   | Дія                                                                                                                                    |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `deep`     | Типове значення — `true`. Укажіть `false`, щоб зберегти початкові посилання в контейнері.                                              |
| `equals`   | Порівнює попереднє й нове значення поля чи box. Типово використовується `Object.is`. Колекції мають окремі правила для змін елементів. |
| `autoBind` | Значення `true` прив’язує методи й генератори до нового об’єкта. Типове значення — `false`.                                            |
| `name`     | Задає назву об’єкта в [DevTools](/uk/devtools.md).                                                                                     |

Для глибокого перетворення потрібні дані без циклів. Якщо бібліотека повертає об’єкт із циклічними посиланнями, зберігайте його в полі `observable.ref`. Для знімка спостережуваних даних використайте [`toJS`](to-js.md).
