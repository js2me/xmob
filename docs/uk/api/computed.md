# computed

`computed(read, options?)` обчислює значення на вимогу й відстежує поля, прочитані під час обчислення. Коли результат змінюється, підписники отримують сповіщення.

Якщо ви показуєте лише наявність товару, різниці між двома одиницями й однією немає. Тут `autorun` виводить `false` один раз, а `true` — лише коли запас вичерпано.

```ts
import { autorun, computed, observable } from '@xmob/core';

const stock = observable.box(2);
const soldOut = computed(() => stock.get() === 0);
const stop = autorun(() => console.log(soldOut.get())); // false

stock.set(1); // still false, no output
stock.set(0); // true
stop();
```

## Читання, запис і декорування гетера {#signatures-and-return-values}

- `computed(read, options?)` створює доступне лише для читання значення `IComputedValue<T>`. Щоб його прочитати, викличте `get(): T`.
- Додайте сетер через `computed(read, { set, ...options })`, щоб отримати `IWritableComputedValue<T>` з методами `get(): T` і `set(value: T): void`.
- `computed(options)` повертає декоратор або анотацію для гетера класу.

Функція `read: () => T` має бути синхронною й без побічних ефектів. xmob визначає залежності під час кожного запуску. Щоб у відповідь на зміну надіслати запит або оновити інше сховище, скористайтеся [`reaction`](reaction.md).

## Параметри {#options}

Для окремого обчислення передайте `IComputedValueOptions<T>` після `read`.

| Параметр    | Поведінка                                                                                                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `equals`    | За замовчуванням порівнює `previous` і `next` через `Object.is`. Якщо повертає `true`, xmob зберігає попередній результат і не сповіщає підписників. Див. [`comparer`](comparer.md). |
| `set`       | `set(value)` змінює вхідні дані в межах [дії](action.md). Без сетера результат можна лише читати.                                                                                    |
| `context`   | Значення `this` для гетера й сетера окремого обчислення. Стрілкові функції зберігають `this` із зовнішньої області.                                                                  |
| `keepAlive` | Якщо вказати `true`, xmob збереже результат у кеші й підписки на вхідні дані навіть коли відпишеться останній підписник. За замовчуванням — `false`.                                 |
| `name`      | Необов’язкова назва обчислення.                                                                                                                                                      |

## Коли xmob використовує готовий результат {#cache-lifetime}

- Перший виклик `get()` запускає `read`. Якщо вхідні дані змінилися, наступний виклик `get()` поверне новий результат навіть посеред групи оновлень.
- Поки є хоча б один підписник, кожне читання повертає той самий результат із кешу, якщо вхідні дані не змінювалися. Кеш також зберігається протягом усієї [дії](action.md) або [транзакції](transaction.md).
- Якщо після завершення зовнішньої групи оновлень не лишилося підписників, наступне читання може знову запустити обчислення. Зважайте, що через `keepAlive` зовнішня підписка може залишитися активною. [Під час серверного рендерингу й до активації моделі](/uk/computed.md#keep-a-result-between-independent-reads) діє тимчасовий кеш.

## Запис через сетер {#writable-values}

Сетер переводить години назад у хвилини. Після `hours.set(1.5)` зберігається значення `90`. Формула для читання `hours` залишається тією самою.

```ts
import { computed, observable } from '@xmob/core';

const minutes = observable.box(30);
const hours = computed(() => minutes.get() / 60, {
  set: (value: number) => minutes.set(value * 60),
});

hours.set(1.5);
console.log(minutes.get(), hours.get()); // 90 1.5
```

Якщо гетер читає сам себе, виникає помилка [xmob 3](/uk/errors/3.md). Запис в обчислюване значення без сетера спричиняє помилку [xmob 4](/uk/errors/4.md).

## computed.struct

Позначте гетер класу анотацією `computed` або дозвольте [`makeAutoObservable`](make-auto-observable.md) визначити її автоматично. Читайте властивість напряму.

Якщо гетер щоразу створює новий об’єкт, використовуйте `computed.struct` (також доступний як `computedStruct`) для порівняння вкладених значень. Тут і `0`, і `0.2` округлюються до `0` пікселів, тож другий об’єкт не спричиняє оновлення.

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

[Стандартні декоратори](/uk/stores.md#standard-decorators) підтримують форми `@computed` і `@computed({ keepAlive: true })`. Для структурного порівняння в об’єкті анотацій запишіть `{ pixel: computed.struct }`. Для окремого обчислення передайте `{ equals: comparer.structural }`.
