# isObservable

`isObservable(value: unknown): boolean` возвращает `true` для наблюдаемых объектов, коллекций, `box`, вычисляемых значений и атомов.

Вызов `isObservable(order.price)` проверяет число `4`. Чтобы узнать, следит ли xmob за самим полем, передайте объект и ключ в `isObservableProp(order, 'price')`.

```ts
import { isComputedProp, isObservable, isObservableProp, observable } from '@xmob/core';

const order = observable({
  price: 4,
  get cents() {
    return this.price * 100;
  },
});

console.log(isObservable(order)); // true
console.log(isObservable(order.price)); // false, проверяем число 4
console.log(isObservableProp(order, 'price')); // true
console.log(isObservableProp(order, 'cents')); // true
console.log(isComputedProp(order, 'cents')); // true
```

## Как проверить поле без чтения {#properties}

- `isObservableProp(target, key)` распознаёт наблюдаемые поля и вычисляемые геттеры.
- `isComputedProp(target, key)` распознаёт только вычисляемые геттеры.

Обе функции принимают объект и ключ типа `PropertyKey`. Они проверяют поле без вызова геттера и возвращают `false`, если поля нет. Чтобы получить атом поля, вызовите [`getAtom(target, key)`](create-atom.md#getatom).

Для записей в [`ObservableMap`](observable-map.md) используйте `map.has(key)`. Результат `isObservableProp(map, key)` зависит от подписок на значение по этому ключу, поэтому по нему нельзя судить о наличии записи.

## Как определить тип объекта {#containers}

Каждая функция в таблице принимает аргумент типа `unknown`. Если функция возвращает `true`, TypeScript уточняет тип аргумента.

| Функция              | Что распознаёт                                                           |
| -------------------- | ------------------------------------------------------------------------ |
| `isObservableObject` | [Объекты](observable.md#observable-object) и хранилища на основе классов |
| `isObservableArray`  | [Массивы](observable-array.md)                                           |
| `isObservableMap`    | [Коллекции Map](observable-map.md)                                       |
| `isObservableSet`    | [Множества Set](observable-set.md)                                       |
| `isBoxedObservable`  | [Контейнер `box`](observable-box.md) с поддержкой записи                 |
| `isComputed`         | [Вычисляемое значение](computed.md), в том числе с поддержкой записи     |

```ts
import { computed, isBoxedObservable, isComputed, observable } from '@xmob/core';

const count = observable.box(2);
const doubled = computed(() => count.get() * 2);

console.log(isBoxedObservable(count), isComputed(doubled)); // true true
console.log(isComputed(doubled.get())); // false, проверяем число 4
```

## Как проверить функцию {#functions}

Функция `isAction(fn)` распознаёт явно объявленные [действия](action.md) и те, которые xmob определил автоматически. Функция `isFlow(fn)` проверяет, [обёрнута ли функция в `flow`](flow.md). Обе проверки принимают саму функцию и возвращают `boolean`.

```ts
import { action, flow, isAction, isFlow } from '@xmob/core';

const save = action(() => 'saved');
const load = flow(function* () {
  yield Promise.resolve();
});

console.log(isAction(save), isFlow(load)); // true true
```

В блоке `catch` вызов [`isFlowCancellationError(error)`](flow.md#cancellation) поможет отличить отмену `flow` от остальных ошибок.
