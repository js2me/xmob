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

[`autorun`](autorun.md) підписується на зміни `point.x` і `point.y`, хоча читає їх через `transaction`. Якщо обчислити суму через `runInAction`, `autorun` не матиме цих підписок.

У другій транзакції значення `point.x` доступне одразу після присвоєння. Водночас `autorun` запуститься знову лише після оновлення обох координат. Тому в консолі з’явиться `5` без проміжного результату `2`.

Вкладені транзакції утворюють одну групу. Реакції запускаються після завершення зовнішньої транзакції. У межах групи [обчислювані значення](computed.md#cache-lifetime) можуть повторно використати попередні результати.

Запис видно одразу, він зберігається й у разі винятку. Групування завершується, щойно `fn` поверне результат, навіть якщо це проміс.

З [`enforceActions: 'always'`](configure.md) у режимі розробки xmob виведе `Use action` для кожної з двох координат. Щоб змінити їх без попереджень, замініть другий виклик `transaction` на [`runInAction`](run-in-action.md).
