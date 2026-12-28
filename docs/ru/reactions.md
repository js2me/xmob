# Реакции {#reactions}

Когда пользователь выбирает файл, реакция может загрузить его содержимое. Если до конца загрузки он выберет другой файл, [`onCleanup`](#restart-work-when-inputs-change) поможет отменить предыдущий запрос. Чтобы просто посчитать выбранные файлы, достаточно [`computed`](computed.md).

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

review.title = 'Source'; // no output while compact
review.debug = true; // no subscription
review.compact = false; // Source true
review.count++; // count is no longer read
stop();
```

По умолчанию [`autorun`](api/autorun.md) запускается сразу. Пока `compact` равен `true`, код читает `count` и пропускает `title`. После переключения на `false` он читает `title`, поэтому изменение `count` больше ничего не выводит. Благодаря `untracked` можно вывести `debug` без подписки на это поле.

За каждый запуск xmob запоминает только синхронные чтения. Чтения после `await`, в таймере и внутри явного действия в этот список не попадают. Подписка, созданная внутри действия или транзакции, запустится после их завершения.

## Как следить только за нужным значением с reaction {#watch-a-selected-value-with-reaction}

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

Здесь [`reaction`](api/reaction.md) следит за `review.file`. Смена пользователя сама по себе ничего не выведет. Когда изменится файл, в консоли появятся прежнее и новое имена файла и текущий пользователь `Lin`.

xmob отслеживает чтения только в первой функции. Вторую он выполняет как действие. По умолчанию она ждёт первого изменения. С `fireImmediately: true` она сработает и при запуске, а вместо предыдущего значения получит `undefined`.

Если вернуть только объект `review`, xmob будет сравнивать ссылки. Прочитайте нужные поля явно. Если вы каждый раз собираете из них новый массив, сравнивайте его элементы с помощью `{ equals: comparer.shallow }`.

## Как дождаться условия с when {#wait-once-with-when}

```ts
import { observable, when } from '@xmob/core';

const connected = observable.box(false);
const ready = when(() => connected.get(), { timeout: 1000 });
connected.set(true);
await ready;
```

Здесь `ready` выполнится, как только `connected` станет истинным. Пока условие не выполнено, `ready.cancel()` отклонит промис с ошибкой `WHEN_CANCELLED`, сигнал отмены — с `WHEN_ABORTED`, а истечение срока ожидания — с `WHEN_TIMEOUT`.

Можно передать колбэк. Тогда [`when(predicate, effect)`](api/when.md) вызовет его один раз и вернёт функцию, с помощью которой можно прекратить ожидание.

## Как отменить запрос при смене файла {#restart-work-when-inputs-change}

Прочитайте `props.id` до отправки запроса, пока `autorun` отслеживает зависимости. При каждом запуске создаётся свой `AbortController`. Когда пользователь выбирает другой файл, функция из `onCleanup` отменяет предыдущий запрос. При закрытии окна просмотра отменится и последний запрос.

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

За один запуск можно зарегистрировать несколько функций очистки. xmob вызовет их в обратном порядке и пропустит прочитанные в них поля при сборе зависимостей. В `reaction` функция `onCleanup` доступна в третьем аргументе эффекта. В примере ниже соединение останется открытым, пока URL прежний.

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

| Параметр `autorun` и `reaction` | Для чего нужен                                                                                |
| ------------------------------- | --------------------------------------------------------------------------------------------- |
| `signal`                        | Остановить подписку по сигналу отмены.                                                        |
| `delay`                         | Отложить запуск на заданное число миллисекунд.                                                |
| `scheduler`                     | Выбрать момент запуска, например `(run) => queueMicrotask(run)`. Имеет приоритет над `delay`. |
| `onError`                       | Обработать синхронную ошибку в отслеживаемом коде.                                            |

Даже с `scheduler` функция `reaction` прочитает начальное значение синхронно, как только завершится группа изменений. У `when` свой набор параметров — `timeout`, `signal` и `onError`.

В [контексте внедрения зависимостей](di.md) текущий инжектор при уничтожении остановит все три вида подписок. Ожидающий промис `when` завершится ошибкой `WHEN_ABORTED`. Выбрать инжектор вручную можно через `injector.run(() => autorun(...))`.

Подписки в модели компонента и её сервисах ждут монтирования. На сервере или при отмене рендеринга они не запустятся.

Вне инжектора вызовите возвращённую функцию отписки или передайте `AbortSignal`. Если хотите сами отписаться и внутри инжектора, задайте `manualCleanup: true`. Ожидание монтирования и сигнал отмены по-прежнему действуют.

Необработанная ошибка остановит эту подписку. Остальные реакции в очереди продолжат работу. Если реакция раз за разом меняет поле, которое сама читает, возможна [ошибка xmob 2](errors/2.md). Проверьте, можно ли вычислить нужное значение в геттере.
