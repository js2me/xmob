# Реакции {#reactions}

Реакции нужны для побочных эффектов, например для загрузки файла при смене адреса. Если достаточно вычислить значение из других полей, используйте [`computed`](computed.md).

- `autorun` запускает функцию сразу и при изменении любого из прочитанных наблюдаемых значений.
- `reaction` сравнивает выбранное значение с предыдущим и при изменении вызывает обработчик.
- `when` ждёт, пока условие выполнится в первый раз.

Чтобы отменить незавершённый запрос перед следующим запуском или при отписке, используйте [`onCleanup`](#restart-work-when-inputs-change).

## За какими полями следит autorun {#track-synchronous-reads-with-autorun}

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

review.title = 'Source'; // в компактном режиме заголовок не нужен
review.debug = true; // untracked читает debug без подписки
review.compact = false; // Source true
review.count++; // теперь функция читает title вместо count
stop();
```

Сначала [`autorun`](api/autorun.md) выводит `2 false`. В компактном режиме функция читает `review.count`, поэтому изменение `review.title` её не запускает. Когда `review.compact` становится равным `false`, функция переключается с `review.count` на `review.title`.

При каждом запуске xmob заново определяет зависимости. Вызов `untracked` позволяет прочитать `review.debug` без подписки. Изменение `review.debug` станет видно при следующем запуске.

xmob отслеживает только синхронные чтения. Если прочитать поле после `await`, в таймере или в функции, обёрнутой в `action`, `autorun` на него не подпишется. Реакцию, созданную внутри действия или транзакции, xmob запускает по завершении самого внешнего вызова.

## Как отслеживать выбранное значение с помощью reaction {#watch-a-selected-value-with-reaction}

Передайте в [`reaction`](api/reaction.md) две функции. Первая возвращает значение для сравнения. Вторую функцию, или эффект, xmob выполняет как действие при каждом изменении результата. Параметр `fireImmediately: true` запускает эффект и при первом чтении.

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

Сначала в консоли появляется `undefined index.ts Ada`. Предыдущего значения ещё нет, поэтому `previous` равен `undefined`. Поле `review.user` читает только эффект. Смена пользователя не запускает реакцию. При смене файла в консоли появляется `index.ts test.ts Lin`.

В первой функции прочитайте нужные поля. Если вернуть только `review`, xmob не подпишется на его поля. Если функция каждый раз создаёт новый массив, сравнивайте его элементы через `{ equals: comparer.shallow }`.

## Как дождаться выполнения условия с помощью when {#wait-once-with-when}

В примере [`when`](api/when.md) возвращает промис, который завершится при подключении. Время ожидания ограничено одной секундой.

```ts
import { observable, when } from '@xmob/core';

const connected = observable.box(false);
const ready = when(() => connected.get(), { timeout: 1000 });
connected.set(true);
await ready;
```

После `connected.set(true)` условие выполнено, и xmob прекращает наблюдение. Если раньше вызвать `ready.cancel()`, промис завершится с ошибкой `WHEN_CANCELLED`. При отмене через `AbortSignal` вы получите `WHEN_ABORTED`, а по истечении времени ожидания — `WHEN_TIMEOUT`.

Можно передать обработчик вторым аргументом. Вызов `when(predicate, effect)` возвращает функцию отписки. Когда условие выполнится, xmob вызовет `effect` один раз.

## Отмена запроса при изменении параметров {#restart-work-when-inputs-change}

Чтобы загрузить новый файл при смене `id`, прочитайте `props.id` синхронно внутри `autorun`. Вызов `onCleanup(() => controller.abort())` отменит предыдущий запрос при смене файла или размонтировании компонента.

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

Ответ мог прийти ещё до отмены запроса. Проверьте `signal.aborted`, чтобы содержимое старого файла или сообщение об ошибке предыдущего запроса не попало в `this.text`.

Если зарегистрировать несколько функций очистки, xmob вызовет их в обратном порядке. Чтение полей при очистке не создаёт подписок.

В `reaction` метод `onCleanup` доступен в третьем аргументе эффекта. При смене `url` можно закрыть старое соединение перед открытием нового. Вызов `stop()` закроет последнее соединение.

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

## Когда запускать и останавливать реакции {#scheduling-and-disposal}

| Параметр `autorun` и `reaction` | Для чего нужен                                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `signal`                        | Остановить подписку по сигналу отмены.                                                                            |
| `delay`                         | Отложить запуск на заданное число миллисекунд.                                                                    |
| `scheduler`                     | Выбрать момент запуска, например `(run) => queueMicrotask(run)`. Если задан `scheduler`, xmob игнорирует `delay`. |
| `onError`                       | Обработать синхронную ошибку в отслеживаемом коде.                                                                |

У `autorun` параметры `delay` и `scheduler` влияют и на первый запуск. У `reaction` они действуют со второго запуска, поскольку для сравнения нужно сразу получить исходное значение. У `when` свои [параметры ожидания и отмены](api/when.md#options-and-cancellation).

В [контексте внедрения зависимостей](di.md) инжектор при уничтожении останавливает `autorun`, `reaction` и `when`. Если `when` ещё ждёт выполнения условия, его промис завершится ошибкой `WHEN_ABORTED`. Чтобы выбрать инжектор, вызовите `injector.run(() => autorun(...))`.

В модели компонента и её сервисах xmob запускает реакции после монтирования. При серверном рендеринге или отмене рендеринга до монтирования они не запускаются.

Без инжектора остановите подписку вручную или передайте `AbortSignal`. Чтобы сохранить подписку после уничтожения инжектора, укажите `manualCleanup: true`. При этом xmob по-прежнему ждёт монтирования и учитывает `signal`.

Без `onError` [`autorun` выводит синхронную ошибку функции в консоль](errors/12.md) и продолжает наблюдать за значениями, прочитанными до ошибки. Необработанное исключение в `reaction` останавливает эту подписку и передаётся вызывающему коду. Остальные реакции в очереди продолжат работу.

Если реакция меняет поле, за которым следит, она может зациклиться. При [ошибке xmob 2](errors/2.md) проверьте, можно ли вычислить нужное значение в геттере.
