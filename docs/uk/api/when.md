# when

`when` чекає, доки функція перевірки вперше поверне `true`. Потім xmob відписується від змін і викликає обробник або завершує проміс. У прикладі час очікування підключення обмежено однією секундою.

```ts
import { observable, when } from '@xmob/core';

const connected = observable.box(false);
const ready = when(() => connected.get(), { timeout: 1000 });

connected.set(true);
await ready;
console.log('Connected');
```

## Очікування через проміс або обробник {#signatures-and-return-values}

- `when(predicate, options?)` повертає `CancellablePromise<void>`. Дочекайтеся виконання умови через `await`. Виклик `cancel()` відхиляє проміс.
- `when(predicate, effect, options?)` повертає `IReactionDisposer`. Викличте його, щоб припинити очікування без запуску ефекту.

`predicate: () => boolean` виконується на початку й підписується на прочитані поля. Якщо перша перевірка успішна, очікування одразу завершується. Обробник `effect: () => void` виконується один раз усередині [дії](action.md).

```ts
import { observable, when } from '@xmob/core';

const count = observable.box(2);
const stop = when(
  () => count.get() === 0,
  () => console.log('All done'),
);

count.set(0); // All done
count.set(1);
count.set(0); // no output
stop(); // safe after a match
```

## Параметри й скасування {#options-and-cancellation}

В `IWhenOptions` задайте `timeout` у мілісекундах, щоб обмежити очікування. Типово обмеження немає. Можна також передати `name`, `signal`, `onError` і `manualCleanup`. У [контексті впровадження](inject.md) знищення інжектора припиняє очікування, якщо не задано `manualCleanup: true`.

Якщо `when` повертає проміс, обгорніть `await` у `try/catch`. Виняток із `predicate` і помилка через перевищення часу потраплять у `catch`, навіть якщо ви передали `onError`. У разі скасування або перевищення часу причину можна дізнатися з повідомлення про помилку.

- `WHEN_CANCELLED` означає, що ваш код викликав `promise.cancel()`.
- `WHEN_ABORTED` означає, що спрацював сигнал скасування або знищено інжектор-власник.
- `WHEN_TIMEOUT` означає, що час сплив до виконання умови.

Якщо ви передали `effect`, відписка й сигнал скасування зупиняють очікування без помилки. У разі перевищення часу або синхронного винятку xmob викликає `onError(error)`. Без обробника xmob викидає виняток.
