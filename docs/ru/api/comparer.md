# comparer

Чтобы задать, какие значения считать равными, передайте функцию сравнения в параметр `equals` у [`computed`](computed.md), [`reaction`](reaction.md) или [`observable.box`](observable-box.md).

Когда `cart.count` меняется с `1` на `2`, функция возвращает новый массив с теми же элементами `['tea', true]`. Функция `comparer.shallow` считает массивы равными. Эффект срабатывает, когда товар заканчивается.

```ts
import { comparer, observable, reaction } from '@xmob/core';

const cart = observable({ item: 'tea', count: 1 });
const stop = reaction(
  () => [cart.item, cart.count > 0],
  ([item, available]) => console.log(item, available),
  { equals: comparer.shallow },
);

cart.count = 2; // товар по-прежнему есть в наличии
cart.count = 0; // tea false
stop();
```

## Как выбрать функцию сравнения {#functions}

Все функции имеют тип `IEqualsComparer<T> = (previous: T, next: T) => boolean`. При результате `true` вызовы `computed` и `observable.box` сохраняют прежнее значение, а `reaction` пропускает эффект. Можно задать свою функцию сравнения. Чтение внутри неё [не создаёт подписок](untracked.md).

- `comparer.default` (`compareDefault`) использует `Object.is`. Два `NaN` равны, `0` и `-0` различаются.
- `comparer.identity` (`compareIdentity`) использует `===`. Два `NaN` различаются, `0` и `-0` равны.
- `comparer.shallow` (`compareShallow`) проверяет один уровень. Для вложенных объектов должны совпасть ссылки.
- `comparer.structural` (`compareStructural`) рекурсивно сравнивает содержимое вложенных объектов.

## Как сравниваются коллекции {#collection-equality}

Функции `shallow` и `structural` сравнивают у объектов собственные перечисляемые поля со строковыми ключами, у массивов — длину и элементы на каждой позиции. Для Map и Set важен порядок обхода. Ключи Map должны совпадать по ссылке, если это объекты. Даты сравниваются по времени, регулярные выражения — по строковому представлению.

Если изменить объект и сравнить его с самим собой, в обоих аргументах будут уже новые данные. Чтобы заметить изменение, возвращайте конкретное поле или создавайте новый снимок при каждом чтении.
