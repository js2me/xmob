# Вычисляемые значения {#computed-values}

У списка файлов уже есть длина. Чтобы понять, когда показывать заглушку «Нет файлов», достаточно проверить `files.length === 0`. Отдельный флаг пришлось бы обновлять при каждом изменении списка. [Вычисляемое значение](api/computed.md) запоминает, от каких данных зависит результат, и вычисляет его по запросу.

## Почему два удаления дают одно обновление {#derive-a-value}

```ts
import { autorun, computed, observable } from '@xmob/core';

const files = observable.array(['one.ts', 'two.ts']);
const empty = computed(() => files.length === 0);
const stop = autorun(() => console.log(empty.get()));

files.pop(); // still false
files.pop(); // true
stop();
```

При запуске `autorun` выведет `false`. Удалим первый файл. В списке остался ещё один, значение `empty` по-прежнему равно `false`, и в консоли ничего нового. Удалим последний файл, и в консоли появится `true`. В классе [`makeAutoObservable`](stores.md#give-a-class-behavior) так же настраивает геттеры.

## Когда можно использовать результат повторно {#when-the-cache-is-shared}

Внутри [действия или транзакции](actions.md#batch-writes) два чтения вычисляемого значения могут вернуть один и тот же объект даже без подписчиков. У вложенных действий кеш общий. Стоит изменить исходные данные, и при следующем чтении xmob проверит, нужно ли пересчитать результат.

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

Первые два вызова `images.get()` возвращают один объект с `size: 128`. После `compact.set(true)` вы получите новый объект с `size: 64`. Это работает и с `@computed`, и с геттерами, которые настроил `makeAutoObservable`. Если один геттер дважды прочитает другой за время вычисления, он тоже сможет использовать первый результат повторно.

Пока на результат подписан компонент или реакция, он остаётся в кеше. Когда завершается внешнее действие или транзакция, xmob освобождает результаты и зависимости, у которых нет подписчиков. Одно временное чтение не запустит подписку на внешний источник.

### Кеш без подписчиков {#keep-a-result-between-independent-reads}

Если нет ни подписчиков, ни активного действия или транзакции, каждое чтение может запустить вычисление заново. Чтобы сохранить результат между вызовами, передайте `{ keepAlive: true }` в `computed(fn, options)` или декоратор `@computed`.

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

С `keepAlive` геттер продолжает следить за исходными данными даже после ухода последнего подписчика. Если компонент открывается ненадолго и читает общий кеш или внешний источник, обычно лучше оставить автоматическую отписку.

При [серверном рендеринге](ssr.md#render-retries) и подготовке модели кеш временный даже с `keepAlive`. React может отказаться от результата рендеринга до подписки. При повторной попытке или первой подписке геттер может выполниться ещё раз.

## Сравнение содержимого массивов {#compare-results}

```ts
import { comparer, computed, observable } from '@xmob/core';

const files = observable.array(['one.ts', 'diagram.png']);
const sources = computed(() => files.filter((name) => name.endsWith('.ts')), {
  equals: comparer.shallow,
});
console.log(sources.get());
```

`filter` каждый раз создаёт новый массив. Если добавить картинку в формате PNG, имена файлов TypeScript и их порядок останутся прежними. Благодаря `comparer.shallow` подписчики пропустят такое обновление.

| Функция сравнения     | Когда значения равны                             |
| --------------------- | ------------------------------------------------ |
| `comparer.default`    | `Object.is`                                      |
| `comparer.identity`   | Сравнение через `===` возвращает `true`          |
| `comparer.shallow`    | Совпадают элементы на первом уровне              |
| `comparer.structural` | Совпадает содержимое на всех уровнях вложенности |

[Функции сравнения](api/comparer.md) можно импортировать по отдельности под именами `compareDefault`, `compareIdentity`, `compareShallow` и `compareStructural`. Для глубокого сравнения результатов геттера класса есть `computed.struct`. На больших объектах полный обход данных иногда обходится дороже самого обновления.

## Сеттер для перевода единиц измерения {#write-through-a-computed-value}

```ts
import { computed, observable } from '@xmob/core';

const bytes = observable.box(1024);
const kib = computed(() => bytes.get() / 1024, {
  set: (next: number) => bytes.set(next * 1024),
});

kib.set(2);
console.log(bytes.get()); // 2048
```

При чтении `kib` геттер переводит байты в КиБ. При записи `2` сеттер выполняет обратный перевод и сохраняет `2048` байт. Сеттер работает как действие. Геттеру оставьте только вычисление. Для записи на диск, например, подойдёт [реакция](reactions.md).

Если геттер читает сам себя, возникнет [ошибка xmob 3](errors/3.md). Вызов `set` без сеттера приведёт к [ошибке xmob 4](errors/4.md).
