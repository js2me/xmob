# observable.box

`observable.box` зберігає одне спостережуване значення. Читайте його через `get()` і замінюйте через `set(value)`.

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
- `observable.box<T>()` повертає `IObservableValue<T | undefined>`. До першого виклику `set` метод `get()` повертає `undefined`.

У реакції `get()` створює підписку. Перший виклик `selection.set(42)` запускає реакцію, повторний виклик із тим самим значенням — ні. Метод `set(next)` повертає `void`.

## Параметри {#options}

За замовчуванням xmob перетворює звичайні об’єкти та вкладені колекції на спостережувані під час створення `box` або прийняття нового значення. Щоб зберегти початкове посилання, передайте `deep: false`.

Метод `set(next)` передає в `equals(previous, next)` поточне значення з `box` і аргумент `next` до перетворення. За замовчуванням xmob використовує `Object.is`. Якщо порівняння повертає `true`, xmob зберігає попереднє значення й пропускає перетворення нового об’єкта та його полів. MobX перетворює нове значення до порівняння.

```ts
import { comparer, observable } from '@xmob/core';

const original = { name: 'Ada' };
const profile = observable.box(original, { deep: false, equals: comparer.shallow });
profile.set({ name: 'Ada' });
console.log(profile.get() === original); // true
```

Поле `name` в обох об’єктах дорівнює `'Ada'`. Функція `comparer.shallow` вважає об’єкти рівними, і `profile.get()` повертає початковий об’єкт.

[`observable(0)`](observable.md) теж створює box. З `observable({ name: 'Ada' })` можна записувати в `name` напряму. Щоб відрізнити ці форми, використайте [`isBoxedObservable`](is-observable.md#containers).
