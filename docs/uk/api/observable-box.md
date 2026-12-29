# observable.box

`observable.box` містить одне значення, яке можна прочитати через `get()` і замінити через `set()`. Спочатку вибраний ідентифікатор не визначений. Вибір `42` двічі спричинить лише одне оновлення.

```ts
import { autorun, observable } from '@xmob/core';

const selection = observable.box<number>();
const stop = autorun(() => console.log(selection.get())); // undefined
selection.set(42); // 42
selection.set(42); // no output
stop();
```

## З початковим значенням і без нього {#signatures}

- `observable.box<T>(value, options?)` починає зі значення `value` і повертає `IObservableValue<T>`.
- `observable.box<T>()` повертає `IObservableValue<T | undefined>`. До першого запису `get()` повертає `undefined`.

Виклик `get()` всередині реакції підписує її на box. `set(next)` повертає `void`. Якщо значення рівні за результатом порівняння, контейнер залишає попереднє.

## Параметри {#options}

За замовчуванням xmob перетворює звичайні об’єкти та вкладені колекції на спостережувані під час створення `box` або прийняття нового значення. Щоб зберегти початкове посилання, передайте `deep: false`.

Під час виклику `set(next)` функція `equals(previous, next)` отримує поточне значення з `box` та початкове значення з `set`. За замовчуванням їх порівнює `Object.is`. Якщо порівняння повертає `true`, xmob пропускає перетворення нового об’єкта та його вкладених даних. MobX перетворює нове значення до порівняння.

Тут `comparer.shallow` знаходить однакове `name` в обох об’єктах, тож `get()` і далі повертає `original`.

```ts
import { comparer, observable } from '@xmob/core';

const original = { name: 'Ada' };
const profile = observable.box(original, { deep: false, equals: comparer.shallow });
profile.set({ name: 'Ada' });
console.log(profile.get() === original); // true
```

[`observable(0)`](observable.md) теж створює box. З `observable({ name: 'Ada' })` можна записувати в `name` напряму. Щоб відрізнити ці форми, використайте [`isBoxedObservable`](is-observable.md#containers).
