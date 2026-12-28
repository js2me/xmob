# when

`when` чекає на перше виконання синхронної умови. Відстеження зупиняється до виклику обробника або виконання промісу. Тут на відкриття з’єднання є одна секунда.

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

`predicate: () => boolean` виконується на початку й підписується на прочитані поля. Якщо перша перевірка успішна, очікування одразу завершується. Обробник `effect: () => void` виконується один раз усередині [дії](action.md). Цей лічильник виведе `All done` лише за першого нуля.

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

Обгорніть `await` у `try/catch` і перевірте повідомлення про помилку, щоб з’ясувати причину зупинки.

- `WHEN_CANCELLED` означає, що ваш код викликав `promise.cancel()`.
- `WHEN_ABORTED` означає, що спрацював сигнал скасування або знищено інжектор-власник.
- `WHEN_TIMEOUT` означає, що час сплив до виконання умови.

У варіанті з обробником і відписка, і сигнал скасування зупиняють очікування без повідомлення. Перевищення часу або синхронний виняток передається в `onError(error)`. Без цього обробника xmob викидає помилку.
