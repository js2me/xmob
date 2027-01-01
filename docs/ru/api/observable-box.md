# observable.box

`observable.box` хранит одно наблюдаемое значение. Читайте его через `get()` и заменяйте через `set(value)`.

```ts
import { autorun, observable } from '@xmob/core';

const selection = observable.box<number>();
const stop = autorun(() => console.log(selection.get())); // undefined
selection.set(42); // 42
selection.set(42); // значение не изменилось
stop();
```

## Начальное значение {#signatures}

- `observable.box<T>(value, options?)` создаёт `IObservableValue<T>` с начальным значением `value`.
- `observable.box<T>()` возвращает `IObservableValue<T | undefined>`. До первого вызова `set` метод `get()` возвращает `undefined`.

Внутри реакции `get()` создаёт подписку. Первый вызов `selection.set(42)` запускает реакцию, повторный вызов с тем же значением — нет. Метод `set(next)` возвращает `void`.

## Параметры {#options}

При создании `box` и замене значения через `set` xmob делает обычные объекты и вложенные коллекции наблюдаемыми. Чтобы сохранить исходную ссылку, укажите `deep: false`.

Метод `set(next)` передаёт в `equals(previous, next)` текущее значение из `box` и аргумент `next` до преобразования. По умолчанию xmob использует `Object.is`. Если функция сравнения возвращает `true`, xmob сохраняет прежнее значение и пропускает преобразование нового объекта и его полей. В MobX преобразование происходит до сравнения.

```ts
import { comparer, observable } from '@xmob/core';

const original = { name: 'Ada' };
const profile = observable.box(original, { deep: false, equals: comparer.shallow });
profile.set({ name: 'Ada' });
console.log(profile.get() === original); // true
```

Поле `name` в обоих объектах равно `'Ada'`. Функция `comparer.shallow` считает объекты равными, и `profile.get()` возвращает исходный объект.

Вызов [`observable(0)`](observable.md) тоже возвращает `box`. У результата `observable({ name: 'Ada' })` можно менять `name` напрямую. Проверить, что перед вами `box`, поможет [`isBoxedObservable`](is-observable.md#containers).
