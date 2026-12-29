# comparer

Передайте функцию сравнения в `equals` у [`computed`](computed.md), [`reaction`](reaction.md) или [`observable.box`](observable-box.md), чтобы задать, какие значения считать равными.

Реакция в примере следит за товаром и его наличием. Каждый раз она получает новый массив, а `comparer.shallow` сравнивает два его элемента. При смене количества с `1` на `2` оба элемента остаются прежними. Когда количество дойдёт до `0`, товар закончится и эффект сработает.

```ts
import { comparer, observable, reaction } from '@xmob/core';

const cart = observable({ item: 'tea', count: 1 });
const stop = reaction(
  () => [cart.item, cart.count > 0],
  ([item, available]) => console.log(item, available),
  { equals: comparer.shallow },
);

cart.count = 2; // same pair, no output
cart.count = 0; // tea false
stop();
```

## Как выбрать функцию сравнения {#functions}

У всех четырёх функций один тип `IEqualsComparer<T> = (previous: T, next: T) => boolean`. При `true` xmob пропускает обновление. Можно написать своё сравнение. Чтение внутри него [не создаёт подписок](untracked.md).

- `comparer.default` (`compareDefault`) использует `Object.is`. Два `NaN` равны, `0` и `-0` различаются.
- `comparer.identity` (`compareIdentity`) использует `===`. Два `NaN` различаются, `0` и `-0` равны.
- `comparer.shallow` (`compareShallow`) проверяет один уровень. Для вложенных объектов должны совпасть ссылки.
- `comparer.structural` (`compareStructural`) рекурсивно сравнивает содержимое вложенных объектов.

## Как сравниваются коллекции {#collection-equality}

`shallow` и `structural` сравнивают объекты по перечисляемым строковым ключам, а массивы — по позициям. Для Map и Set важен порядок обхода. Ключи-объекты в Map должны совпадать по ссылке даже при структурном сравнении. Даты сравниваются по времени, а регулярные выражения — по строковому представлению.

Если изменить объект и сравнить его с самим собой, старые значения уже не восстановить. Возвращайте нужное поле или создавайте новый снимок при каждом чтении, как в примере выше.
