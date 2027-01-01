# Реакції {#reactions}

Для побічних ефектів використовуйте реакції, для обчислюваних значень — [`computed`](computed.md). Через [`onCleanup`](#restart-work-when-inputs-change) можна скасувати незавершений запит перед наступним запуском або під час відписки.

## Що відстежує autorun під час кожного запуску {#track-synchronous-reads-with-autorun}

```ts
import { autorun, observable, untracked } from '@xmob/core';

const review = observable({ compact: true, count: 2, title: 'Files', debug: false });
const stop = autorun(() => {
  const label = review.compact ? review.count : review.title;
  console.log(
    label,
    untracked(() => review.debug),
  );
});

review.title = 'Source'; // no output while compact
review.debug = true; // no subscription
review.compact = false; // Source true
review.count++; // count is no longer read
stop();
```

Спочатку [`autorun`](api/autorun.md) виводить `2 false`. У компактному режимі функція читає `review.count`, тому зміна `review.title` її не запускає. Коли `review.compact` набуває значення `false`, функція перемикається з `review.count` на `review.title`.

Під час кожного запуску xmob заново визначає залежності. Виклик `untracked` дає змогу прочитати `review.debug` без підписки. Зміну `review.debug` буде видно під час наступного запуску.

xmob відстежує лише синхронні читання. Якщо прочитати поле після `await`, у таймері чи у функції, обгорнутій в `action`, `autorun` на нього не підпишеться. Реакцію, створену всередині дії або транзакції, xmob запускає після завершення зовнішнього виклику.

## Як вибрати значення для reaction {#watch-a-selected-value-with-reaction}

```ts
import { observable, reaction } from '@xmob/core';

const review = observable({ file: 'index.ts', user: 'Ada' });
const stop = reaction(
  () => review.file,
  (file, previous) => console.log(previous, file, review.user),
  { fireImmediately: true },
);

review.user = 'Lin';
review.file = 'test.ts';
stop();
```

Спочатку в консолі з’являється `undefined index.ts Ada`. Попереднього значення ще немає, тому `previous` дорівнює `undefined`. Поле `review.user` читає лише ефект. Зміна користувача не запускає [`reaction`](api/reaction.md). Коли файл змінюється, у консолі з’являється `index.ts test.ts Lin`.

Залежності збирає лише перша функція. Друга виконується як дія й за замовчуванням чекає на зміну. З `fireImmediately: true` вона також виконається на початку й отримає `undefined` замість попереднього значення.

Якщо повернути лише `review`, відстежуватиметься посилання на об’єкт. Читайте потрібні поля. Якщо щоразу повертаєте їхні значення в новому масиві, `{ equals: comparer.shallow }` порівнюватиме його елементи.

## Як дочекатися виконання умови за допомогою when {#wait-once-with-when}

```ts
import { observable, when } from '@xmob/core';

const connected = observable.box(false);
const ready = when(() => connected.get(), { timeout: 1000 });
connected.set(true);
await ready;
```

Після `connected.set(true)` умову виконано, і xmob припиняє спостереження. Якщо раніше викликати `ready.cancel()`, проміс завершиться з помилкою `WHEN_CANCELLED`. У разі скасування через `AbortSignal` ви отримаєте `WHEN_ABORTED`, а після закінчення часу очікування — `WHEN_TIMEOUT`.

Можна передати обробник другим аргументом. Виклик [`when(predicate, effect)`](api/when.md) повертає функцію скасування підписки. Коли умова виконається, xmob викличе `effect` один раз.

## Скасування запиту в разі зміни параметрів {#restart-work-when-inputs-change}

Щоб завантажити новий файл у разі зміни `id`, прочитайте `props.id` синхронно всередині `autorun`. Виклик `onCleanup(() => controller.abort())` скасує попередній запит у разі зміни файлу або демонтування компонента.

```tsx
import { autorun, component, makeAutoObservable } from '@xmob/core';

class Preview {
  text = 'Loading…';

  constructor(readonly props: { id: string }) {
    makeAutoObservable(this, { props: false });
    autorun(({ onCleanup }) => {
      const id = props.id;
      const controller = new AbortController();
      const { signal } = controller;
      onCleanup(() => controller.abort());
      this.text = 'Loading…';

      fetch('/files/' + encodeURIComponent(id), { signal })
        .then((response) => {
          if (!response.ok) throw new Error('File unavailable');
          return response.text();
        })
        .then((text) => {
          if (!signal.aborted) this.text = text;
        })
        .catch(() => {
          if (!signal.aborted) this.text = 'Unable to load this file';
        });
    });
  }
}

export const FilePreview = component(Preview, (model) => <pre>{model.text}</pre>);
```

Відповідь могла надійти ще до скасування запиту. Перевірте `signal.aborted`, щоб вміст старого файлу або повідомлення про помилку попереднього запиту не потрапили в `this.text`.

Для одного запуску можна зареєструвати кілька функцій очищення. xmob викличе їх у зворотному порядку й проігнорує поля, які вони прочитають.

У `reaction` метод `onCleanup` доступний у третьому аргументі ефекту. Коли змінюється `url`, можна закрити попереднє з’єднання перед відкриттям нового. Виклик `stop()` закриє останнє з’єднання.

```ts
import { observable, reaction } from '@xmob/core';

const url = observable.box('wss://example.com/events');
const stop = reaction(
  url.get,
  (next, previous, { onCleanup }) => {
    const socket = new WebSocket(next);
    onCleanup(() => socket.close());
  },
  { fireImmediately: true },
);
stop();
```

## Коли реакції запускаються й зупиняються {#scheduling-and-disposal}

| Параметр для `autorun` і `reaction` | Що робить                                                                                            |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `signal`                            | Припиняє підписку за сигналом скасування.                                                            |
| `delay`                             | Відкладає запуск на вказану кількість мілісекунд.                                                    |
| `scheduler`                         | Визначає, коли викликати `run`, наприклад `(run) => queueMicrotask(run)`. Має пріоритет над `delay`. |
| `onError`                           | Перехоплює синхронні помилки у відстежуваному коді.                                                  |

Для `autorun` параметри `delay` і `scheduler` впливають і на перший запуск. Для `reaction` вони діють із другого запуску, оскільки для порівняння потрібно одразу отримати початкове значення. У `when` свої [параметри очікування й скасування](api/when.md#options-and-cancellation).

У [контексті впровадження залежностей](di.md) поточний інжектор під час знищення припиняє всі три види підписок. Проміс `when`, який ще очікує, відхиляється з `WHEN_ABORTED`. Щоб самостійно вибрати інжектор, скористайтеся `injector.run(() => autorun(...))`.

Підписки, створені в моделі компонента або його сервісах, чекають на монтування. На сервері або якщо фреймворк відкине результат рендерингу, вони не запустяться.

Без інжектора викличте повернену функцію зупинки або передайте `AbortSignal`. Усередині інжектора можна взяти очищення на себе за допомогою `manualCleanup: true`. Сигнал і очікування монтування діють і далі.

Без `onError` [`autorun` виводить синхронну помилку функції в консоль](errors/12.md) і далі стежить за значеннями, прочитаними до помилки. Необроблений виняток у `reaction` зупиняє цю підписку й передається коду, що її викликав. Інші реакції в черзі виконаються.

Якщо реакція постійно змінює поле, яке читає, може виникнути [xmob 2](errors/2.md). Перевірте, чи не можна обчислити значення прямо в гетері.
