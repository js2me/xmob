# createAtom

`createAtom(name, onObserved?, onUnobserved?)` повертає `IAtom`, який пов’язує зовнішнє значення з xmob. Значення зберігає ваш код. Атом відстежує, які функції читають це значення, і сповіщає їх про зміни.

```ts
import { autorun, createAtom } from '@xmob/core';

let width = 320;
const size = createAtom(
  'width',
  () => console.log('Start'),
  () => console.log('Stop'),
);

function readWidth() {
  size.reportObserved();
  return width;
}

const stop = autorun(() => console.log(readWidth())); // Start, 320
width = 640;
size.reportChanged(); // 640
stop(); // Stop
```

Присвоєння `width = 640` змінює звичайну змінну. У консолі з’явиться `640`, коли ви викличете `size.reportChanged()`.

## IAtom

Передайте назву у вигляді рядка й за потреби дві функції типу `Lambda` (`() => void`). Під’єднайтеся до джерела в `onObserved`, коли з’явиться перший підписник. Закрийте з’єднання в `onUnobserved`, коли відпишеться останній.

- Виклик `reportObserved(): boolean` у `readWidth` реєструє читання. Якщо прочитати ширину напряму, без реакції, метод поверне `false`.
- Після оновлення значення викличте `reportChanged(): void`, щоб сповістити підписників.

Щоб створити атом без функцій зворотного виклику, використайте `new Atom()`. Перегляньте приклад [відстеження розміру елемента](/uk/atoms.md#connect-an-external-source) у браузері через `ResizeObserver`.

## getAtom

`getAtom(target, key?)` повертає атом типу `IAtom`. Для `box`, обчислюваного значення чи всієї спостережуваної колекції достатньо одного аргументу. Для поля об’єкта вкажіть об’єкт і ключ. Якщо атома немає, виникне [помилка xmob 5](/uk/errors/5.md).

Щоб перевірити поле об’єкта до виклику `getAtom`, використовуйте [`isObservableProp`](is-observable.md#properties). У `ObservableMap` атом окремого ключа може існувати лише на час підписки. Наявність ключа перевіряйте через `map.has(key)`.

## onBecomeObserved та onBecomeUnobserved {#onbecomeobserved-and-onbecomeunobserved}

`onBecomeObserved(target, callback)` викликає передану функцію, коли з’являється перший підписник. Щоб стежити за полем, додайте його ключ, як у `onBecomeObserved(user, 'name', callback)`. `onBecomeUnobserved` приймає ті самі аргументи й викликає функцію, коли відписується останній підписник. Кожен виклик повертає функцію, що прибирає лише відповідний обробник.

```ts
import { autorun, observable, onBecomeObserved, onBecomeUnobserved } from '@xmob/core';

const user = observable({ name: 'Ada' });
const offStart = onBecomeObserved(user, 'name', () => console.log('Start'));
const offEnd = onBecomeUnobserved(user, 'name', () => console.log('Stop'));

const stop = autorun(() => console.log(user.name)); // Start, Ada
stop(); // Stop
offStart();
offEnd();
```

У прикладі `stop()` зупиняє реакцію, а `offStart()` і `offEnd()` видаляють обробники.
