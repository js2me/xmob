# observable

`observable(value)` дає xmob змогу відстежувати зміни об’єкта чи колекції. Для примітива функція повертає box. У цьому замовленні `autorun` читає `price` й `quantity`. Зміна будь-якого з полів оновлює суму.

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
- `observable(array, options?)` повертає `IObservableArray<T>`. Для масиву лише для читання викликайте [`observable.array`](observable-array.md) напряму.
- `observable(map, options?)` повертає `ObservableMap<K, V>`. Для створення з об’єкта чи ітерованої послідовності пар використайте [`observable.map`](observable-map.md).
- `observable(set, options?)` повертає `ObservableSet<T>`. Для довільної ітерованої послідовності скористайтеся [`observable.set`](observable-set.md).
- `observable(primitive, options?)` повертає `IObservableValue<T>`. Читайте через `get()`, записуйте через `set(value)`. Щоб так само обгорнути довільне значення, використайте [`observable.box`](observable-box.md).

Уже спостережуване значення або екземпляр власного класу повертається без змін. Щоб відстежувати поля класу, викличте [`makeAutoObservable`](make-auto-observable.md) чи [`makeObservable`](make-observable.md) у конструкторі.

## observable.object

`observable.object(props, annotations?, options?)` працює як `observable({ ... })`. Обидва виклики створюють об’єкт й автоматично визначають спостережувані поля, [обчислювані гетери](computed.md), [автоматичні дії](make-auto-observable.md#inference) та [flow](flow.md). Змінюйте повернений об’єкт. Записи в початковий об’єкт оминають xmob.

Якщо прочитати `order.discount` до появи поля, ви підпишетеся на його створення. Відстежуйте наявність ключа через `'discount' in order`, а зміни списку ключів через `Object.keys(order)`. Для ключів-об’єктів виберіть [`observable.map`](observable-map.md).

## Як вибрати спосіб відстеження для кожного поля {#annotations}

Для звичайного об’єкта другим аргументом передайте `AnnotationsMap<T>`, де ключі — назви полів.

### observable.deep

`observable` і `observable.deep` відстежують заміну поля та рекурсивно перетворюють вкладені об’єкти, масиви, Map і Set. Функція, що читає `order.customer.name`, підписується на цей шлях і може ігнорувати зміни `order.customer.email`. Для автоматично визначених полів даних глибоке перетворення ввімкнене за замовчуванням.

### observable.ref

Залишає значення без змін і відстежує його заміну. Це зручно для зовнішнього клієнта чи знімка, який замінюють повністю. Якщо значення вже спостережуване, читання його полів і далі може створювати підписки.

### observable.shallow

Відстежує контейнер, залишаючи елементи без змін. У прикладі xmob може відстежувати довжину `table.rows`. І рядок у масиві, і вибраний рядок посилаються на початковий об’єкт.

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
