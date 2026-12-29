# observable.box

`observable.box` хранит одно значение. Читайте его через `get()` и заменяйте через `set()`. В примере сначала ничего не выбрано. Два вызова `set(42)` подряд приведут к одному обновлению.

```ts
import { autorun, observable } from '@xmob/core';

const selection = observable.box<number>();
const stop = autorun(() => console.log(selection.get())); // undefined
selection.set(42); // 42
selection.set(42); // no output
stop();
```

## Начальное значение {#signatures}

- `observable.box<T>(value, options?)` создаёт `IObservableValue<T>` с начальным значением `value`.
- `observable.box<T>()` возвращает `IObservableValue<T | undefined>`. До первой записи `get()` вернёт `undefined`.

Если реакция вызывает `get()`, она подписывается на изменения значения. Метод `set(next)` возвращает `void`. Если при сравнении значения равны, в `box` остаётся прежнее.

## Параметры {#options}

По умолчанию xmob превращает обычные объекты и вложенные коллекции в наблюдаемые при создании `box` или принятии нового значения. Чтобы сохранить исходную ссылку, укажите `deep: false`.

При вызове `set(next)` функция `equals(previous, next)` получает текущее значение из `box` и исходное значение из `set`. По умолчанию их сравнивает `Object.is`. Если сравнение возвращает `true`, xmob пропускает преобразование нового объекта и его вложенных данных. MobX преобразует новое значение до сравнения.

Здесь `comparer.shallow` видит одинаковое поле `name` у обоих объектов, и `get()` по-прежнему возвращает `original`.

```ts
import { comparer, observable } from '@xmob/core';

const original = { name: 'Ada' };
const profile = observable.box(original, { deep: false, equals: comparer.shallow });
profile.set({ name: 'Ada' });
console.log(profile.get() === original); // true
```

Вызов [`observable(0)`](observable.md) тоже вернёт `box`. У результата `observable({ name: 'Ada' })` можно менять поле `name` напрямую. Проверить, что у вас именно `box`, поможет [`isBoxedObservable`](is-observable.md#containers).
