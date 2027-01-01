# Вычисляемые значения {#computed-values}

Чтобы узнать, пуст ли список файлов, достаточно проверить его длину. Передайте проверку в [`computed`](api/computed.md), и xmob сам отследит, когда результат изменится. Хранить отдельный флаг не нужно.

## Когда подписчики получают уведомление {#derive-a-value}

```ts
import { autorun, computed, observable } from '@xmob/core';

const files = observable.array(['one.ts', 'two.ts']);
const empty = computed(() => files.length === 0);
const stop = autorun(() => console.log(empty.get()));

files.pop(); // результат по-прежнему false
files.pop(); // true
stop();
```

Сначала `autorun` выводит `false`. Первый вызов `files.pop()` оставляет в списке один файл. Результат проверки прежний, поэтому реакция не запускается. Второй вызов удаляет последний файл, и в консоли появляется `true`.

Функция [`makeAutoObservable`](stores.md#give-a-class-behavior) автоматически превращает геттеры класса в вычисляемые значения.

## Когда xmob использует кеш {#when-the-cache-is-shared}

В пределах одного [действия или транзакции](actions.md#batch-writes) xmob сохраняет результат вычисления даже без подписчиков. Вложенные действия используют тот же кеш.

```ts
import { computed, observable, runInAction } from '@xmob/core';

const compact = observable.box(false);
const images = computed(() => ({ size: compact.get() ? 64 : 128 }));

runInAction(() => {
  const first = images.get();
  console.log(images.get() === first); // true
  compact.set(true);
  console.log(images.get().size); // 64
  console.log(images.get() === first); // false
});
```

Пока `compact` не меняется, `images.get()` возвращает один и тот же объект. После `compact.set(true)` следующий вызов `images.get()` возвращает новый объект `{ size: 64 }`.

Так же работают геттеры с `@computed` или `makeAutoObservable`. Если один геттер дважды читает другой, xmob может использовать результат первого чтения повторно.

По умолчанию xmob хранит результат, пока у него есть подписчики. Если к концу внешнего действия или транзакции подписчиков нет, xmob очищает кеш и перестаёт следить за исходными данными. Разовое чтение без подписки не подключает внешний источник.

### Кеш без подписчиков {#keep-a-result-between-independent-reads}

Без подписчиков отдельные вызовы `get()` могут повторять вычисление. Чтобы сохранить результат между вызовами, передайте `{ keepAlive: true }` в `computed(fn, options)` или декоратор `@computed`.

```ts
import { computed, observable } from '@xmob/core';

class Avatar {
  @observable accessor compact = false;

  @computed({ keepAlive: true })
  get images() {
    return { size: this.compact ? 64 : 128 };
  }
}

const avatar = new Avatar();
const first = avatar.images;
console.log(avatar.images === first); // true
avatar.compact = true;
console.log(avatar.images.size); // 64
```

С `keepAlive` геттер продолжает следить за исходными данными и без подписчиков. Если при закрытии компонента нужно отключиться от внешнего источника, оставьте `keepAlive` выключенным.

При [серверном рендеринге](ssr.md#render-retries) и подготовке модели xmob создаёт временный кеш даже с `keepAlive`. React может отменить рендеринг до подписки. При повторной попытке или первой подписке xmob может снова вызвать геттер.

## Как сравнить два массива по содержимому {#compare-results}

Метод `filter` каждый раз создаёт новый массив. Чтобы сравнивать элементы по порядку, передайте в `equals` функцию `comparer.shallow`.

```ts
import { comparer, computed, observable } from '@xmob/core';

const files = observable.array(['one.ts', 'diagram.png']);
const sources = computed(() => files.filter((name) => name.endsWith('.ts')), {
  equals: comparer.shallow,
});
console.log(sources.get());
```

Если на `sources` подписана реакция, добавление изображения в `files` её не запустит. Список файлов с расширением `.ts` останется прежним, и xmob сохранит массив `['one.ts']`.

| Функция сравнения     | Когда значения равны                             |
| --------------------- | ------------------------------------------------ |
| `comparer.default`    | `Object.is` возвращает `true`                    |
| `comparer.identity`   | Сравнение через `===` возвращает `true`          |
| `comparer.shallow`    | Совпадают элементы на первом уровне              |
| `comparer.structural` | Совпадает содержимое на всех уровнях вложенности |

[Функции сравнения](api/comparer.md) можно импортировать по отдельности под именами `compareDefault`, `compareIdentity`, `compareShallow` и `compareStructural`. Для глубокого сравнения результатов геттера класса используйте `computed.struct`. На больших объектах такое сравнение иногда занимает больше времени, чем само обновление.

## Как менять исходные данные через сеттер {#write-through-a-computed-value}

В этом примере значение хранится в байтах. Чтобы читать и менять его в кибибайтах, задайте в геттере и сеттере взаимно обратные преобразования.

```ts
import { computed, observable } from '@xmob/core';

const bytes = observable.box(1024);
const kib = computed(() => bytes.get() / 1024, {
  set: (next: number) => bytes.set(next * 1024),
});

kib.set(2);
console.log(bytes.get()); // 2048
```

При вызове `kib.set(2)` xmob выполняет сеттер как действие и меняет `bytes` на `2048`. Геттер должен только вычислять результат. Для побочных эффектов, например записи на диск, используйте [реакцию](reactions.md).

Если геттер читает сам себя, возникнет [ошибка xmob 3](errors/3.md). Вызов `set` без сеттера приведёт к [ошибке xmob 4](errors/4.md).
