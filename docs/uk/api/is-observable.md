# isObservable

`isObservable(value: unknown): boolean` повертає `true` для спостережуваних об’єктів, колекцій, `box`, обчислюваних значень і атомів.

Виклик `isObservable(order.price)` перевіряє число `4`. Щоб дізнатися, чи стежить xmob за самим полем, передайте об’єкт і ключ у `isObservableProp(order, 'price')`.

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

## Як перевірити властивість без читання {#properties}

- `isObservableProp(target, key)` розпізнає спостережувані поля й обчислювані гетери.
- `isComputedProp(target, key)` розпізнає лише обчислювані гетери.

Передайте об’єкт і ключ типу `PropertyKey`. Обидві функції повертають `false`, якщо властивості немає, і жодна не викликає гетер. Щоб отримати атом поля, викличте [`getAtom(target, key)`](create-atom.md#getatom).

Для записів у [`ObservableMap`](observable-map.md) використовуйте `map.has(key)`. Результат `isObservableProp(map, key)` залежить від підписок на значення за цим ключем, тому за ним не можна визначити наявність запису.

## Як визначити тип контейнера {#containers}

Ці функції приймають значення типу `unknown`. Якщо перевірка успішна, TypeScript звужує тип значення.

| Перевірка типу       | Що розпізнає                                                                   |
| -------------------- | ------------------------------------------------------------------------------ |
| `isObservableObject` | [Звичайні об’єкти](observable.md#observable-object) й сховища на основі класів |
| `isObservableArray`  | [Масиви](observable-array.md)                                                  |
| `isObservableMap`    | [Map](observable-map.md)                                                       |
| `isObservableSet`    | [Множини](observable-set.md)                                                   |
| `isBoxedObservable`  | [Контейнер box](observable-box.md) із підтримкою запису                        |
| `isComputed`         | [Обчислюване значення](computed.md), зокрема й доступне для запису             |

```ts
import { computed, isBoxedObservable, isComputed, observable } from '@xmob/core';

const count = observable.box(2);
const doubled = computed(() => count.get() * 2);

console.log(isBoxedObservable(count), isComputed(doubled)); // true true
console.log(isComputed(doubled.get())); // false, the number 4
```

## Як перевірити функцію {#functions}

Передайте саму функцію в `isAction(fn)` або `isFlow(fn)`. Перша перевірка розпізнає як явно задані [дії](action.md), так і ті, що xmob визначив автоматично. Друга перевіряє, [чи обгорнуто функцію в `flow`](flow.md). Обидві повертають `boolean`.

```ts
import { action, flow, isAction, isFlow } from '@xmob/core';

const save = action(() => 'saved');
const load = flow(function* () {
  yield Promise.resolve();
});

console.log(isAction(save), isFlow(load)); // true true
```

У блоці `catch` за допомогою [`isFlowCancellationError(error)`](flow.md#cancellation) можна перевірити, чи скасовано flow.
