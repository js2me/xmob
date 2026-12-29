# computed

`computed(read, options?)` вычисляет результат при чтении и следит за полями, которые понадобились для расчёта. Подписчики получают уведомление, когда меняется результат.

Например, для пометки «Нет в наличии» неважно, осталось два товара или один. `autorun` выведет `false` один раз и напечатает `true`, только когда остаток станет нулевым.

```ts
import { autorun, computed, observable } from '@xmob/core';

const stock = observable.box(2);
const soldOut = computed(() => stock.get() === 0);
const stop = autorun(() => console.log(soldOut.get())); // false

stock.set(1); // still false, no output
stock.set(0); // true
stop();
```

## Как создать вычисляемое значение {#signatures-and-return-values}

- `computed(read, options?)` создаёт `IComputedValue<T>` для чтения через `get(): T`.
- Добавьте сеттер через `computed(read, { set, ...options })`. Получится `IWritableComputedValue<T>` с методами `get(): T` и `set(value: T): void`.
- `computed(options)` возвращает декоратор или аннотацию для геттера класса.

Функция `read: () => T` должна работать синхронно и без побочных эффектов. Зависимости собираются заново при каждом вызове. Для отправки запроса или обновления другого хранилища при изменении данных используйте [`reaction`](reaction.md).

## Параметры {#options}

Для отдельного вычисляемого значения передайте `IComputedValueOptions<T>` вторым аргументом после `read`.

| Параметр    | Поведение                                                                                                                                                         |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `equals`    | Сравнивает `previous` и `next`. По умолчанию это `Object.is`. При `true` xmob оставляет старый результат и пропускает уведомления. См. [`comparer`](comparer.md). |
| `set`       | `set(value)` меняет исходные данные внутри [действия](action.md). Без сеттера доступно только чтение.                                                             |
| `context`   | Значение `this` для геттера и сеттера отдельного вычисления. Стрелочные функции сохраняют `this` из внешней области.                                              |
| `keepAlive` | При `true` кеш и подписки на исходные данные сохранятся после ухода последнего подписчика. По умолчанию `false`.                                                  |
| `name`      | Необязательное имя вычисления.                                                                                                                                    |

## Когда xmob использует кеш {#cache-lifetime}

- Первый `get()` вызывает `read`. Если исходные данные изменятся, следующий `get()` увидит новый результат даже в середине действия.
- Пока есть подписчики, они используют общий кеш. Кеш также действует в пределах одного [действия](action.md) или [транзакции](transaction.md).
- Если к концу внешней группы изменений подписчиков нет, при следующем чтении расчёт может повториться. С `keepAlive` подписка на внешний источник может остаться открытой. При [серверном рендеринге и подготовке модели](/ru/computed.md#keep-a-result-between-independent-reads) кеш временный.

## Как обновить исходные данные через сеттер {#writable-values}

Сеттер переводит часы обратно в минуты. После `hours.set(1.5)` в поле минут будет `90`. При чтении часы по-прежнему вычисляются по той же формуле.

```ts
import { computed, observable } from '@xmob/core';

const minutes = observable.box(30);
const hours = computed(() => minutes.get() / 60, {
  set: (value: number) => minutes.set(value * 60),
});

hours.set(1.5);
console.log(minutes.get(), hours.get()); // 90 1.5
```

Если геттер обратится к самому себе, возникнет ошибка [xmob 3](/ru/errors/3.md). Попытка записи без сеттера вызовет [xmob 4](/ru/errors/4.md).

## computed.struct

Пометьте геттер класса как `computed` или доверьте выбор [`makeAutoObservable`](make-auto-observable.md). Читать геттер можно как обычное поле.

Если геттер каждый раз создаёт новый объект, `computed.struct` (он же `computedStruct`) сравнит объекты по содержимому, включая вложенные значения. В примере и `0`, и `0.2` округляются до пикселя `0`. При втором чтении подписчик не получит уведомления.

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
cursor.x = 0.2; // another { x: 0 }, no output
cursor.x = 0.8; // 1
stop();
```

Для геттеров есть [стандартные декораторы](/ru/stores.md#standard-decorators) `@computed` и `@computed({ keepAlive: true })`. Для сравнения по структуре в списке аннотаций укажите `{ pixel: computed.struct }`. В отдельном вызове `computed` передайте `{ equals: comparer.structural }`.
