# Действия и асинхронный код {#actions-and-async-work}

Обновим счётчик в два шага. Сначала запишем общее число файлов, затем отметим все четыре как проверенные. Если объединить обе записи в [действие](api/action.md), счётчик сразу перейдёт от «0 из 0» к «4 из 4».

## Что увидит реакция {#batch-writes}

```ts
import { action, autorun, observable, runInAction } from '@xmob/core';

const review = observable({ done: 0, total: 0 });
const stop = autorun(() => console.log(review.done, review.total));
const finish = action(() => {
  review.done = review.total;
});

runInAction(() => {
  review.total = 4;
  finish();
});
stop();
```

`autorun` выведет `0 0` и затем `4 4`. Внутри `finish` поле `review.total` уже равно `4`. Реакция подождёт, пока завершится внешний вызов `runInAction`. Если на полпути возникнет исключение, сделанные записи сохранятся.

При повторном чтении [вычисляемого значения](computed.md#when-the-cache-is-shared) внутри действия xmob использует кеш. Если поменять одно из исходных полей, уже следующее чтение вернёт свежий результат.

| Функция                                              | Когда пригодится                                                                                    |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [`action(fn)` или `action(name, fn)`](api/action.md) | Обернуть функцию для повторных вызовов. Чтения внутри неё не добавят зависимостей вызывающему коду. |
| [`runInAction(fn)`](api/run-in-action.md)            | Выполнить несколько изменений сразу и получить результат `fn`.                                      |
| [`transaction(fn)`](api/transaction.md)              | Объединить записи и продолжить отслеживать чтения.                                                  |
| [`untracked(fn)`](api/untracked.md)                  | Прочитать значение без подписки на изменения.                                                       |
| [`action.bound`](api/action.md#action-bound)         | Передать метод как обработчик события и сохранить `this`.                                           |

Для методов, которые настроил `makeAutoObservable`, важен контекст вызова. Из обработчика клика метод выполнится как действие. Если его вызовет вычисляемый геттер, xmob запомнит, какие поля метод прочитал для геттера.

## Почему после await нужно новое действие {#update-after-an-await}

Как только асинхронная функция доходит до `await`, она возвращает промис. На этом действие заканчивается. В `loadFiles` мы сразу показываем статус `loading`. Когда придёт ответ, запишем список файлов и статус `ready` вместе, в новом действии.

```ts
import { observable, runInAction } from '@xmob/core';

const review = observable({ files: [] as string[], status: 'idle' });

export async function loadFiles(load: () => Promise<string[]>) {
  runInAction(() => {
    review.status = 'loading';
  });
  try {
    const files = await load();
    runInAction(() => {
      review.files = files;
      review.status = 'ready';
    });
  } catch (error) {
    runInAction(() => {
      review.status = 'error';
    });
    throw error;
  }
}
```

Если список зависит от пропса, старый запрос может завершиться позже нового. [Отмените его при смене пропса](reactions.md#restart-work-when-inputs-change) и проверьте сигнал отмены перед записью результата.

## Отмена запроса в flow {#cancel-a-flow}

[`flow`](api/flow.md) превращает синхронный генератор в функцию, которая возвращает промис с методом `cancel()`. Каждый шаг генератора, в том числе продолжение после `yield`, выполняется как отдельное действие.

```ts
import { flow, isFlowCancellationError, observable } from '@xmob/core';

const state = observable({ text: '', busy: false });

const load = flow(function* (url: string): Generator<Promise<string>, void, string> {
  const controller = new AbortController();
  state.busy = true;
  try {
    state.text = yield fetch(url, { signal: controller.signal }).then((res) => res.text());
  } finally {
    controller.abort();
    state.busy = false;
  }
});

export function start(url: string) {
  const request = load(url);
  request.catch((error) => {
    if (!isFlowCancellationError(error)) console.error(error);
  });
  return () => request.cancel();
}
```

Чтобы прервать загрузку, вызовите функцию, которую вернул `start`. xmob вызовет `cancel()` у значения из `yield`, если такой метод есть, выполнит синхронный блок `finally` и отклонит промис с `FlowCancellationError`. У промиса `fetch` нет метода `cancel()`, поэтому сам HTTP-запрос мы прерываем через `controller.abort()` в `finally`.

У метода класса можно указать `flow.bound`, чтобы сохранить `this`. Если TypeScript по-прежнему видит в результате вызова генератор, используйте `flowResult(model.load())`. Так вы получите тип промиса с методом отмены.

## Как найти записи вне действий {#check-action-boundaries}

В режиме разработки [`configure({ enforceActions: 'observed' })`](api/configure.md) выдаёт предупреждение, если вы меняете поле с подписчиками вне действия. Чтобы проверять и поля без подписчиков, укажите `'always'`. По умолчанию действует `'never'`. В любом режиме запись выполнится. В продакшен-сборке предупреждений нет.

Настройка общая для всего приложения. Если меняете её в тесте, верните прежнее значение после проверки.
