# createAtom

`createAtom(name, onObserved?, onUnobserved?)` возвращает `IAtom` для связи внешних данных с xmob. Значение хранится в вашем коде. Атом запоминает, кто его читает, и сообщает подписчикам об изменениях.

В примере `width` — обычная переменная. Функция `readWidth()` сообщает о чтении, а после `size.reportChanged()` реакция `autorun` узнаёт новую ширину.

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

## IAtom

Передайте строковое имя и при необходимости две функции типа `Lambda` (`() => void`). В `onObserved` подключитесь к источнику, когда появится первый подписчик. В `onUnobserved` закройте соединение после ухода последнего.

- В геттере вызовите `reportObserved(): boolean`. Метод регистрирует чтение и возвращает `false`, если его никто не отслеживает.
- После записи нового значения вызовите `reportChanged(): void`, чтобы уведомить подписчиков.

Если обработчики не нужны, достаточно `new Atom()`. В примере с `ResizeObserver` показано, [как следить за размером элемента](/ru/atoms.md#connect-an-external-source) в браузере.

## getAtom

`getAtom(target, key?)` возвращает `IAtom`. Передайте `box`, вычисляемое значение или наблюдаемую коллекцию напрямую. Для отдельного поля передайте объект и ключ. Если атома у поля нет, возникнет ошибка [xmob 5](/ru/errors/5.md). Заранее проверить поле можно через [`isObservableProp`](is-observable.md#properties).

## onBecomeObserved и onBecomeUnobserved {#onbecomeobserved-and-onbecomeunobserved}

`onBecomeObserved(target, callback)` вызывает обработчик при появлении первого подписчика. Для отдельного поля передайте ещё и ключ, например `onBecomeObserved(user, 'name', callback)`. Функция `onBecomeUnobserved` принимает те же аргументы и срабатывает после ухода последнего подписчика. Каждый вызов возвращает функцию, которая снимает только этот обработчик.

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
