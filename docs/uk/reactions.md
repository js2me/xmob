# Реакції {#reactions}

Коли користувач вибирає файл, реакція може завантажити його попередній перегляд. Якщо до завершення запиту вибрано інший файл, [`onCleanup`](#restart-work-when-inputs-change) може скасувати запит. Для обчислення кількості вибраних файлів та подібних значень використовуйте [`computed`](computed.md).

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

За замовчуванням [`autorun`](api/autorun.md) запускається одразу. Поки `compact` має значення true, він читає `count` і пропускає `title`. Коли `compact` змінюється на false, він починає читати `title`, тож збільшення `count` більше нічого не виводить. Завдяки `untracked` можна вивести `debug` без підписки.

Враховуються лише синхронні читання. Читання після `await`, у таймері чи в явно оголошеній дії не додають залежностей. Підписка, створена під час групування змін, починає діяти після завершення групи.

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

Тут [`reaction`](api/reaction.md) стежить за `review.file`. Якщо змінити лише `user`, нічого не з’явиться. Коли зміниться `file`, ефект виведе попередній файл, новий файл і поточного користувача `Lin`.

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

Тут `ready` виконається, щойно `connected` стане true. Під час очікування проміс відхилиться з `WHEN_CANCELLED` після виклику `ready.cancel()`, з `WHEN_ABORTED` у разі скасування сигналом або з `WHEN_TIMEOUT` після вичерпання часу.

Якщо зручніше передати обробник, [`when(predicate, effect)`](api/when.md) виконає ефект один раз і поверне функцію для припинення очікування.

## Як скасувати запит під час зміни файлу {#restart-work-when-inputs-change}

Прочитайте `props.id` перед запитом, щоб `autorun` міг його відстежити. Кожен запуск має власний `AbortController`. Коли користувач вибирає інший файл, `onCleanup` перериває попередній запит. Закриття попереднього перегляду перериває останній запит.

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

Для одного запуску можна зареєструвати кілька функцій очищення. xmob викличе їх у зворотному порядку й проігнорує поля, які вони прочитають. Ефект `reaction` отримує `onCleanup` у третьому аргументі. Тут сокет залишається відкритим, доки не зміниться вибраний URL.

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

Навіть із планувальником `reaction` синхронно читає початкове значення, щойно завершиться група змін. Для `when` можна окремо задати `timeout`, `signal` та `onError`.

У [контексті впровадження залежностей](di.md) поточний інжектор під час знищення припиняє всі три види підписок. Проміс `when`, який ще очікує, відхиляється з `WHEN_ABORTED`. Щоб самостійно вибрати інжектор, скористайтеся `injector.run(() => autorun(...))`.

Підписки, створені в моделі компонента або його сервісах, чекають на монтування. На сервері або якщо фреймворк відкине результат рендерингу, вони не запустяться.

Без інжектора викличте повернену функцію зупинки або передайте `AbortSignal`. Усередині інжектора можна взяти очищення на себе за допомогою `manualCleanup: true`. Сигнал і очікування монтування діють і далі.

Необроблена помилка зупиняє цю підписку. Інші реакції в черзі виконаються. Якщо реакція постійно змінює поле, яке читає, може виникнути [xmob 2](errors/2.md). Перевірте, чи не можна обчислити значення прямо в гетері.
