# when

`when` ждёт, пока функция проверки впервые вернёт `true`. Затем xmob отписывается от изменений и вызывает обработчик или завершает промис. В примере время ожидания подключения ограничено одной секундой.

```ts
import { observable, when } from '@xmob/core';

const connected = observable.box(false);
const ready = when(() => connected.get(), { timeout: 1000 });

connected.set(true);
await ready;
console.log('Connected');
```

## Как дождаться выполнения условия {#signatures-and-return-values}

- `when(predicate, options?)` возвращает `CancellablePromise<void>`. Дождитесь результата через `await`. При вызове `cancel()` промис завершится с ошибкой.
- `when(predicate, effect, options?)` возвращает функцию типа `IReactionDisposer`. Вызовите её, чтобы прекратить ожидание без запуска эффекта.

xmob отслеживает поля, которые функция `predicate: () => boolean` читает синхронно. Если условие уже выполнено, ждать изменений не придётся. Обработчик `effect: () => void` xmob выполняет один раз как [действие](action.md).

Если вы меняете несколько полей внутри действия, `when` проверяет условие по завершении действия. Промежуточные значения на результат не влияют.

```ts
import { observable, when } from '@xmob/core';

const count = observable.box(2);
const stop = when(
  () => count.get() === 0,
  () => console.log('All done'),
);

count.set(0); // All done
count.set(1);
count.set(0); // повторно обработчик не запускается
stop(); // можно вызвать и после выполнения условия
```

## Параметры и отмена {#options-and-cancellation}

Параметр `timeout` в `IWhenOptions` ограничивает время ожидания в миллисекундах. По умолчанию ограничения нет. Также доступны `name`, `signal`, `onError` и `manualCleanup`. В [контексте внедрения зависимостей](inject.md) уничтожение инжектора прерывает ожидание, если вы не указали `manualCleanup: true`.

Если `when` возвращает промис, оберните `await` в `try/catch`. Исключение из `predicate` и ошибка по тайм-ауту попадут в `catch`, даже если вы передали `onError`. При отмене или тайм-ауте причину можно узнать по сообщению ошибки.

- `WHEN_CANCELLED` — вы вызвали `promise.cancel()`.
- `WHEN_ABORTED` — сработал сигнал отмены или инжектор остановил подписку.
- `WHEN_TIMEOUT` — время ожидания истекло раньше, чем выполнилось условие.

Если вы передали `effect`, отписка и сигнал отмены останавливают ожидание без ошибки. При тайм-ауте или синхронном исключении xmob вызывает `onError(error)`. Без обработчика xmob выбрасывает исключение.
