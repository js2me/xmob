# isObservable

`isObservable(value: unknown): boolean` распознаёт наблюдаемые объекты, коллекции, `box`, вычисляемые значения и атомы.

У поля и его текущего значения результат проверки может отличаться. Вызов `isObservable(order.price)` проверит число `4`. Чтобы проверить само поле цены, передайте объект и имя поля в `isObservableProp`.

```ts
import { isComputedProp, isObservable, isObservableProp, observable } from '@xmob/core';

const order = observable({
  price: 4,
  get cents() {
    return this.price * 100;
  },
});

console.log(isObservable(order)); // true
console.log(isObservable(order.price)); // false, the number 4
console.log(isObservableProp(order, 'price')); // true
console.log(isObservableProp(order, 'cents')); // true
console.log(isComputedProp(order, 'cents')); // true
```

## Как проверить поле без чтения {#properties}

- `isObservableProp(target, key)` вернёт `true` и для наблюдаемого поля `price`, и для вычисляемого геттера `cents`.
- `isComputedProp(target, key)` вернёт `true` только для вычисляемого геттера `cents`.

Обе функции принимают объект и ключ типа `PropertyKey`. Они пропускают вызов геттера и возвращают `false`, если поля нет. Получить атом поля можно через [`getAtom(target, key)`](create-atom.md#getatom).

## Как определить тип объекта {#containers}

Эти функции принимают `unknown`. Если проверка прошла, TypeScript уточнит тип значения.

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
console.log(isComputed(doubled.get())); // false, the number 4
```

## Как проверить функцию {#functions}

Передайте саму функцию в `isAction(fn)` или `isFlow(fn)`. Первая проверка распознаёт и явно объявленные [действия](action.md), и те, что xmob определил автоматически. Вторая проверяет, [обёрнута ли функция в `flow`](flow.md). Обе возвращают `boolean`.

```ts
import { action, flow, isAction, isFlow } from '@xmob/core';

const save = action(() => 'saved');
const load = flow(function* () {
  yield Promise.resolve();
});

console.log(isAction(save), isFlow(load)); // true true
```

В блоке `catch` вызов [`isFlowCancellationError(error)`](flow.md#cancellation) поможет отличить отмену `flow` от остальных ошибок.
