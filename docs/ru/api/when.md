# when

`when` ждёт, пока синхронная проверка впервые вернёт `true`. Сначала xmob снимает подписку, затем вызывает вашу функцию или завершает промис. В примере на установку соединения есть одна секунда.

```ts
import { observable, when } from '@xmob/core';

const connected = observable.box(false);
const ready = when(() => connected.get(), { timeout: 1000 });

connected.set(true);
await ready;
console.log('Connected');
```

## Как дождаться события через промис или обработчик {#signatures-and-return-values}

- `when(predicate, options?)` возвращает `CancellablePromise<void>`. Дождитесь результата через `await`. При вызове `cancel()` промис завершится с ошибкой.
- `when(predicate, effect, options?)` возвращает функцию типа `IReactionDisposer`. Вызовите её, чтобы прекратить ожидание без запуска эффекта.

При запуске `predicate: () => boolean` читает поля и подписывается на них. Если условие уже выполнено, ждать изменений не придётся. Функция `effect: () => void` сработает один раз внутри [действия](action.md). В примере `All done` появится только при первом обнулении счётчика.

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

## Параметры и отмена {#options-and-cancellation}

В `IWhenOptions` можно ограничить время ожидания параметром `timeout` в миллисекундах. По умолчанию ограничения нет. Доступны также `name`, `signal`, `onError` и `manualCleanup`. В [контексте DI](inject.md) уничтожение инжектора прерывает ожидание, если вы не указали `manualCleanup: true`.

Оберните `await` в `try/catch`. По сообщению ошибки можно узнать, почему ожидание прервалось.

- `WHEN_CANCELLED` — код вызвал `promise.cancel()`.
- `WHEN_ABORTED` — сработал сигнал отмены или инжектор закрыл подписку.
- `WHEN_TIMEOUT` — время истекло раньше, чем выполнилось условие.

В варианте с обработчиком отписка и сигнал отмены останавливают ожидание без ошибки. При тайм-ауте или синхронном исключении xmob вызовет `onError(error)`. Если обработчика нет, ошибка пойдёт дальше.
