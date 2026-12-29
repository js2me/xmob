# transaction

`transaction<T>(fn: () => T, context?): T` групує записи й далі відстежує читання. Вона одразу викликає `fn`, передає `context` як `this` і повертає результат.

```ts
import { autorun, observable, transaction } from '@xmob/core';

const point = observable({ x: 0, y: 0 });
const stop = autorun(() => {
  const sum = transaction(() => point.x + point.y);
  console.log(sum); // 0, then 5
});

transaction(() => {
  point.x = 2;
  point.y = 3;
});
stop();
```

## Відстеження читань і запуск реакцій {#tracking-and-timing}

Зовнішній [`autorun`](autorun.md) відстежує читання всередині `transaction`. Читання всередині `action` не додаються до його залежностей.

Вкладені транзакції утворюють одну групу. Реакції запускаються після завершення зовнішньої транзакції. У межах групи [обчислювані значення](computed.md#cache-lifetime) можуть повторно використати попередні результати.

Запис видно одразу, він зберігається й у разі винятку. Групування завершується, щойно `fn` поверне результат, навіть якщо це проміс.

У транзакції діють [попередження про записи поза діями](configure.md). Щоб позначити оновлення як дію й не відстежувати читання, викличте [`runInAction`](run-in-action.md).
