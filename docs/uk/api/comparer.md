# comparer

Щоб визначити, які зміни спричиняють оновлення, передайте функцію порівняння в параметрі `equals` для [`computed`](computed.md), [`reaction`](reaction.md) або [`observable.box`](observable-box.md).

Реакція стежить за товаром і його наявністю. Вираз щоразу повертає новий масив. `comparer.shallow` порівнює обидва елементи, тому зміна кількості з `1` до `2` не запускає ефект. Коли кількість падає до `0`, товар закінчується й ефект спрацьовує.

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

## Як вибрати спосіб порівняння {#functions}

Усі чотири функції мають сигнатуру `IEqualsComparer<T> = (previous: T, next: T) => boolean`. Якщо функція повертає `true`, xmob пропускає оновлення. Можна написати й власну функцію. Читання під час порівняння [не відстежуються](untracked.md).

- `comparer.default` (`compareDefault`) використовує `Object.is`. Функція вважає два значення `NaN` рівними й розрізняє `0` та `-0`.
- `comparer.identity` (`compareIdentity`) використовує `===`. Два значення `NaN` вважаються різними, а обидва нулі — рівними.
- `comparer.shallow` (`compareShallow`) порівнює лише перший рівень. Вкладені об’єкти збігаються, лише якщо обидва посилання вказують на той самий об’єкт.
- `comparer.structural` (`compareStructural`) порівнює вміст вкладених значень на всіх рівнях.

## Як порівнюються колекції {#collection-equality}

`shallow` і `structural` порівнюють об’єкти за перелічуваними рядковими ключами, а масиви — за позиціями. Для Map і Set важливий порядок перебору. Ключі-об’єкти в Map мають збігатися за посиланням навіть за структурного порівняння. Дати порівнюються за мітками часу, а регулярні вирази — за рядковим поданням.

Порівняння зміненого об’єкта із самим собою не відновить старих значень. Повертайте потрібне поле або щоразу створюйте новий знімок даних, як у прикладі вище.
