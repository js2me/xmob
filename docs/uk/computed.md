# Обчислювані значення {#computed-values}

Щоб визначити, коли показувати «Файлів немає», перевірте `files.length === 0`. Окремий прапорець довелося б оновлювати після кожної зміни списку. [Обчислюване значення](api/computed.md) відстежує поля, які читає, і виконує обчислення за потреби.

## Чому два видалення спричиняють одне оновлення {#derive-a-value}

```ts
import { autorun, computed, observable } from '@xmob/core';

const files = observable.array(['one.ts', 'two.ts']);
const empty = computed(() => files.length === 0);
const stop = autorun(() => console.log(empty.get()));

files.pop(); // still false
files.pop(); // true
stop();
```

На початку `autorun` виведе `false`. Після першого видалення у списку ще є файл, тому `empty` залишається `false` і в консолі нічого не з’являється. Коли ви видалите останній файл, `empty` зміниться на `true`. У класі [`makeAutoObservable`](stores.md#give-a-class-behavior) автоматично налаштовує гетери саме так.

## Коли читання використовують спільний результат із кешу {#when-the-cache-is-shared}

У межах [дії або транзакції](actions.md#batch-writes) два читання обчислюваного значення можуть повернути той самий об’єкт навіть без підписників. Вкладені дії використовують спільний кеш. Якщо залежність зміниться, наступне читання знову перевірить результат.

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

У прикладі перші два читання повертають той самий об’єкт із `size: 128`. Після `compact.set(true)` ви отримаєте новий об’єкт із `size: 64`. Це працює також із `@computed` та гетерами, які налаштовує `makeAutoObservable`. Якщо гетер двічі читає інший гетер під час одного обчислення, він може використати готовий результат.

Поки компонент або реакція підписані на значення, результат залишається в кеші. Коли завершується зовнішня дія чи транзакція, xmob звільняє невикористані результати й залежності. Разове читання саме по собі не створить підписку на зовнішнє джерело.

### Кеш без підписників {#keep-a-result-between-independent-reads}

За межами групи змін кожне окреме читання може знову запускати обчислення, якщо немає підписників. Щоб зберегти результат між викликами, передайте `{ keepAlive: true }` у `computed(fn, options)` або декоратору `@computed`.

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

З `keepAlive` гетер залишається підписаним на залежності навіть після зникнення останнього компонента. Якщо компонент існує недовго й читає спільне сховище або зовнішнє джерело, зазвичай краще залишити автоматичне очищення.

Під час [серверного рендерингу](ssr.md#render-retries) та підготовки моделі кеш тимчасовий навіть із `keepAlive`. React може відкинути результат рендерингу до підписки. Тоді повторна спроба або перша справжня підписка може знову викликати гетер.

## Порівняння вмісту масиву {#compare-results}

```ts
import { comparer, computed, observable } from '@xmob/core';

const files = observable.array(['one.ts', 'diagram.png']);
const sources = computed(() => files.filter((name) => name.endsWith('.ts')), {
  equals: comparer.shallow,
});
console.log(sources.get());
```

`filter` щоразу створює новий масив. Якщо додати PNG-файл, у списку файлів TypeScript залишаться ті самі назви в тому самому порядку. З `comparer.shallow` підписники можуть пропустити це оновлення.

| Функція порівняння    | Критерій рівності                           |
| --------------------- | ------------------------------------------- |
| `comparer.default`    | `Object.is`                                 |
| `comparer.identity`   | Оператор `===` повертає true                |
| `comparer.shallow`    | Елементи першого рівня збігаються           |
| `comparer.structural` | Вкладені значення збігаються на всіх рівнях |

[Функції порівняння](api/comparer.md) можна імпортувати окремо як `compareDefault`, `compareIdentity`, `compareShallow` і `compareStructural`. Для гетера класу `computed.struct` вмикає структурне порівняння. Для великих об’єктів перевірте, чи обхід даних не коштує дорожче за оновлення, якого ви хочете уникнути.

## Сетер, що перетворює одиниці вимірювання {#write-through-a-computed-value}

```ts
import { computed, observable } from '@xmob/core';

const bytes = observable.box(1024);
const kib = computed(() => bytes.get() / 1024, {
  set: (next: number) => bytes.set(next * 1024),
});

kib.set(2);
console.log(bytes.get()); // 2048
```

Читання `kib` перетворює байти на КіБ. Запис `2` перетворює їх назад на `2048` байтів. Сетер виконується як дія. Уникайте записів у гетері, а для збереження на диск та подібних операцій використовуйте [реакцію](reactions.md).

Гетер, який читає сам себе, спричиняє [xmob 3](errors/3.md). Виклик `set` без сетера спричиняє [xmob 4](errors/4.md).
