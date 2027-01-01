# computed

`computed(read, options?)` возвращает вычисляемое значение. При первом вызове `get()` xmob запускает `read`. Подписчики получают уведомление, только когда меняется результат.

```ts
import { autorun, computed, observable } from '@xmob/core';

const stock = observable.box(2);
const soldOut = computed(() => stock.get() === 0);
const stop = autorun(() => console.log(soldOut.get())); // false

stock.set(1); // товар ещё есть, soldOut по-прежнему равен false
stock.set(0); // true
stop();
```

## Как создать вычисляемое значение {#signatures-and-return-values}

- `computed(read, options?)` возвращает `IComputedValue<T>` с методом `get(): T`.
- `computed(read, { set, ...options })` возвращает `IWritableComputedValue<T>` с методами `get(): T` и `set(value: T): void`.
- `computed(options)` возвращает декоратор или аннотацию для геттера класса.

Функция `read: () => T` должна работать синхронно и без побочных эффектов. При каждом вызове xmob заново определяет её зависимости. Если при изменении данных нужно отправить запрос или обновить другое хранилище, используйте [`reaction`](reaction.md).

## Параметры {#options}

Передайте объект типа `IComputedValueOptions<T>` вторым аргументом после `read`.

| Параметр    | Поведение                                                                                                                                          |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `equals`    | [Сравнивает](comparer.md) результаты, по умолчанию через `Object.is`. Если они равны, xmob сохраняет прежнее значение и не уведомляет подписчиков. |
| `set`       | xmob выполняет сеттер `set(value)` как [действие](action.md). Без сеттера значение можно только читать.                                            |
| `context`   | Задаёт `this` для функций `read` и `set`. Стрелочные функции сохраняют `this` из внешней области видимости.                                        |
| `keepAlive` | При `true` xmob сохраняет кеш и продолжает следить за исходными данными даже без подписчиков. По умолчанию `false`.                                |
| `name`      | Задаёт имя вычисляемого значения.                                                                                                                  |

## Когда xmob использует кеш {#cache-lifetime}

- Подписчики используют общий кеш. После изменения исходных данных `get()` возвращает актуальный результат даже в середине действия.
- В пределах [действия](action.md) или [транзакции](transaction.md) xmob сохраняет результат и без подписчиков. По умолчанию в конце внешнего вызова xmob очищает кеш значений, на которые никто не подписан.
- С `keepAlive: true` xmob сохраняет и результат, и подписки на внешние источники. При [серверном рендеринге и подготовке модели](/ru/computed.md#keep-a-result-between-independent-reads) кеш остаётся временным.

## Как обновить исходные данные через сеттер {#writable-values}

Сеттер переводит часы в минуты. Вызов `hours.set(1.5)` меняет значение `minutes` на `90`.

```ts
import { computed, observable } from '@xmob/core';

const minutes = observable.box(30);
const hours = computed(() => minutes.get() / 60, {
  set: (value: number) => minutes.set(value * 60),
});

hours.set(1.5);
console.log(minutes.get(), hours.get()); // 90 1.5
```

Если геттер обратится к самому себе, возникнет [ошибка xmob 3](/ru/errors/3.md). Вызов `set` без сеттера приведёт к [ошибке xmob 4](/ru/errors/4.md).

## computed.struct

Если геттер каждый раз создаёт новый объект, `computed.struct` (или `computedStruct`) сравнивает объекты по содержимому, включая вложенные значения.

Геттер `pixel` округляет координату. При изменении `x` с `0` на `0.2` результат округления остаётся прежним. Реакция запускается повторно, когда `x` становится равным `0.8` и округляется до `1`.

```ts
import { autorun, computed, observable } from '@xmob/core';

class Cursor {
  @observable accessor x = 0;

  @computed.struct
  get pixel() {
    return { x: Math.round(this.x) };
  }
}

const cursor = new Cursor();
const stop = autorun(() => console.log(cursor.pixel.x)); // 0
cursor.x = 0.2; // после округления снова 0
cursor.x = 0.8; // 1
stop();
```

Геттеры с `computed` читают как обычные поля. Используйте [`makeAutoObservable`](make-auto-observable.md) или [стандартные декораторы](/ru/stores.md#standard-decorators) `@computed` и `@computed({ keepAlive: true })`.

Для сравнения по содержимому в списке аннотаций укажите `{ pixel: computed.struct }`. Если вы вызываете `computed` как функцию, передайте `{ equals: comparer.structural }`.
