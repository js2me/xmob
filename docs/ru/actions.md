# Действия и асинхронный код {#actions-and-async-work}

[Действие](api/action.md) объединяет несколько изменений состояния. Например, если вы обновляете сразу два счётчика, реакция увидит оба новых значения за один запуск.

## Что увидит реакция {#batch-writes}

Поле `review.total` хранит общее число файлов, а `review.done` показывает, сколько из них уже проверено. Обновим оба счётчика за один вызов `runInAction`.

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

Сначала `autorun` выводит `0 0`. Функция `finish` уже видит новое значение `review.total` и присваивает `review.done` число `4`. Когда `runInAction` завершается, `autorun` выводит `4 4`. Промежуточная пара `0 4` в консоль не попадает.

Если одно действие вызывает другое, xmob запускает реакции после завершения внешнего действия. При исключении уже внесённые изменения сохраняются.

При повторном чтении [вычисляемого значения](computed.md#when-the-cache-is-shared) в одном действии xmob использует кеш. Если исходные данные изменились, при следующем обращении xmob проверит, нужен ли пересчёт.

| Задача                                                                           | Что использовать                                     |
| -------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Создать функцию, которая при каждом вызове выполняет одно действие, как `finish` | [`action(fn)` или `action(name, fn)`](api/action.md) |
| Сразу выполнить действие и получить результат `fn`                               | [`runInAction(fn)`](api/run-in-action.md)            |
| Сгруппировать изменения и сохранить отслеживание зависимостей                    | [`transaction(fn)`](api/transaction.md)              |
| Прочитать значение без подписки на его изменения                                 | [`untracked(fn)`](api/untracked.md)                  |
| Передать метод как обработчик события и сохранить `this`                         | [`action.bound`](api/action.md#action-bound)         |

Если реакция вызывает функцию, созданную через `action`, она не подписывается на поля, которые читает эта функция. Для методов, которые [`makeAutoObservable`](api/make-auto-observable.md) определяет автоматически, поведение зависит от места вызова. В обработчике клика метод выполняется как действие. В вычисляемом геттере xmob учитывает поля, которые прочитал метод, как зависимости геттера.

## Почему после await нужно новое действие {#update-after-an-await}

На первом `await` асинхронная функция возвращает промис, и действие завершается. Когда данные загрузятся, обновите список файлов и статус в новом вызове `runInAction`.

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

При успешной загрузке реакция увидит статус `ready` вместе с новым списком файлов. При ошибке статус изменится на `error`, а прежний список останется на месте.

Если вызвать `loadFiles` дважды, первый запрос может завершиться позже второго и заменить свежие данные устаревшими. [Отменяйте предыдущий запрос при изменении пропса](reactions.md#restart-work-when-inputs-change) и проверяйте `signal.aborted` перед обновлением списка.

## Отмена запроса в flow {#cancel-a-flow}

Если загрузку нужно уметь отменять, передайте функцию-генератор в [`flow`](api/flow.md). В примере вызов `load(url)` возвращает промис с методом `cancel()`. При каждом продолжении генератора после `yield` xmob начинает новое действие.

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

Функция `start(url)` возвращает функцию отмены. Сохраните её при запуске (`const cancel = start(url)`) и вызовите `cancel()`, когда нужно прервать загрузку.

При отмене xmob сначала вызывает `cancel()` у значения, переданного в `yield`, если такой метод есть. Затем xmob выполняет синхронную часть `finally`. У промиса `fetch` нет метода `cancel()`, поэтому в `finally` мы прерываем HTTP-запрос через `controller.abort()` и сбрасываем `state.busy`.

Промис `request` завершается с ошибкой `FlowCancellationError`. В примере `isFlowCancellationError` помогает отличить отмену от ошибки загрузки.

Для метода класса используйте [`flow.bound`](api/flow.md#flow-bound), если нужно сохранить `this`. Если TypeScript определяет результат вызова как генератор, [`flowResult(model.load())`](api/flow.md#flowresult) даст ему тип промиса с методом отмены.

## Как найти прямые изменения состояния {#check-action-boundaries}

В режиме разработки вызовите [`configure({ enforceActions: 'observed' })`](api/configure.md). Если вы измените `review.total` напрямую, пока на него подписан `autorun`, xmob выведет в консоль `Use action`. Значение поля при этом изменится. В первом примере оба счётчика обновляются через `runInAction`, поэтому предупреждения нет.

Чтобы проверять и поля без подписчиков, выберите `'always'`. По умолчанию предупреждения отключены (`'never'`). В продакшен-сборке xmob пропускает проверку.

Все хранилища одного экземпляра xmob используют общую настройку. Если вы изменили её в тесте, восстановите прежний режим в блоке `finally`.
