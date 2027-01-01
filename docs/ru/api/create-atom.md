# createAtom

`createAtom(name, onObserved?, onUnobserved?)` возвращает атом типа `IAtom`. Он позволяет подписать реакции xmob на изменения данных из внешнего источника. Вы храните значение, а атом уведомляет подписчиков.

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

Присваивание `width = 640` меняет обычную переменную. В консоли появится `640`, когда вы вызовете `size.reportChanged()`.

## IAtom

Передайте строковое имя и две необязательные функции типа `Lambda` (`() => void`). В `onObserved` подключитесь к источнику при первой подписке. В `onUnobserved` отключитесь от источника, когда не останется подписчиков.

- Вызов `reportObserved(): boolean` в `readWidth` регистрирует чтение. Если прочитать ширину напрямую, без реакции, метод вернёт `false`.
- Когда данные изменятся, вызовите `reportChanged(): void`, чтобы уведомить подписчиков.

Если обработчики не нужны, достаточно `new Atom()`. В примере с `ResizeObserver` показано, [как следить за размером элемента](/ru/atoms.md#connect-an-external-source) в браузере.

## getAtom

`getAtom(target, key?)` возвращает атом типа `IAtom`. Для `box`, вычисляемого значения или всей наблюдаемой коллекции достаточно одного аргумента. Для поля объекта укажите объект и ключ. Если атома нет, возникнет [ошибка xmob 5](/ru/errors/5.md).

Чтобы проверить поле объекта до вызова `getAtom`, используйте [`isObservableProp`](is-observable.md#properties). В `ObservableMap` атом отдельного ключа может существовать только на время подписки. Наличие ключа проверяйте через `map.has(key)`.

## onBecomeObserved и onBecomeUnobserved {#onbecomeobserved-and-onbecomeunobserved}

`onBecomeObserved(target, callback)` регистрирует обработчик для первой подписки. Функция `onBecomeUnobserved` принимает те же аргументы. Её обработчик срабатывает, когда у поля или объекта не остаётся подписчиков.

Для отдельного поля укажите ключ вторым аргументом, например `onBecomeObserved(user, 'name', callback)`. Обе функции возвращают функцию отписки. В примере `stop()` останавливает реакцию, а `offStart()` и `offEnd()` удаляют обработчики.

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
