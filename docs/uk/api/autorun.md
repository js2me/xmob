# autorun

`autorun(view, options?)` один раз виконує `view` і стежить за прочитаними значеннями. Кожен запуск замінює попередній набір залежностей.

Доки `user.online` має значення `false`, реакція виводить `Offline` й не стежить за іменем. Коли користувач з’являється в мережі, реакція виводить `Lin` і підписується на зміни `user.name`.

```ts
import { autorun, observable } from '@xmob/core';

const user = observable({ name: 'Ada', online: false });
const stop = autorun(() => console.log(user.online ? user.name : 'Offline'));

user.name = 'Lin'; // name was never read
user.online = true; // Lin
user.name = 'Sam'; // Sam
stop();
```

## Що відстежує функція і як її зупинити {#callback-and-return-value}

Під час кожного запуску xmob відстежує поля, які `view(context)` читає синхронно, зокрема через допоміжні функції. Читання після `await`, у таймері чи всередині явно оголошеної дії [`action`](action.md) не створює підписки. Результат `view` xmob ігнорує.

Якщо [`makeAutoObservable`](make-auto-observable.md#inference) визначив метод автоматично, xmob відстежує поля, які цей метод читає під час виклику з `autorun`. Наприклад, якщо `readCount()` повертає `this.count`, то `autorun(() => store.readCount())` запуститься знову, коли зміниться `store.count`.

В аргументі `context` типу `IReactionContext` доступні два методи.

- `onCleanup(fn)` виконує `fn` перед наступним викликом `view` і під час припинення підписки. Кілька обробників xmob виконає синхронно у зворотному порядку без відстеження їхніх читань.
- Завдяки `dispose()` функція `view` може зупинити себе навіть під час першого запуску.

У прикладі `stop` — функція скасування підписки типу `IReactionDisposer`. Якщо середовище підтримує `Symbol.dispose`, запис `using stop = autorun(...)` зупинить реакцію під час виходу з блоку. За замовчуванням [інжектор](create-injector.md) зупиняє свої підписки під час закриття.

## Параметри {#options}

За замовчуванням `autorun` виконується синхронно наприкінці поточної групи змін. У моделі з відкладеною активацією перший запуск чекає на монтування. [`reaction`](reaction.md) приймає ті самі `IAutorunOptions`.

| Параметр         | Дія                                                                                                      |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| `name`           | Визначає назву підписки для діагностики.                                                                 |
| `delay`          | Затримка перед запуском у мілісекундах. Типове значення — `0`.                                           |
| `scheduler(run)` | Викличте `run` у потрібний момент. Якщо задано `scheduler`, xmob ігнорує `delay`.                        |
| `signal`         | Скасування припиняє підписку. Якщо сигнал уже спрацював, першого запуску не буде.                        |
| `onError(error)` | Обробляє синхронні помилки. Без обробника xmob припиняє підписку й повторно викидає помилку.             |
| `manualCleanup`  | З `true` у разі знищення інжектора підписку зупиняєте ви. Відкладена активація й `signal` далі працюють. |

## Очищення перед повторним запуском {#cleanup-example}

```ts
import { autorun, observable } from '@xmob/core';

const room = observable.box('Lobby');
const stop = autorun(({ onCleanup }) => {
  const name = room.get();
  console.log('Join', name);
  onCleanup(() => console.log('Leave', name));
});

room.set('Docs'); // Leave Lobby, Join Docs
stop(); // Leave Docs
```

Коли виконується функція очищення, `room.get()` уже повертає `'Docs'`, а у змінній `name` попереднього запуску залишилося `'Lobby'`. Тому `Leave Lobby` з’являється в консолі перед `Join Docs`.

Використайте [`reaction`](reaction.md), щоб порівняти вибране значення до запуску ефекту, або [`when`](when.md), щоб зупинитися після першого виконання умови.
