# Дії та асинхронний код {#actions-and-async-work}

Об’єднуйте пов’язані зміни в [дію](api/action.md), щоб реакції не бачили проміжних значень.

## Що бачить реакція {#batch-writes}

Поле `review.total` зберігає загальну кількість файлів, а `review.done` показує, скільки з них уже перевірено. Оновимо обидва лічильники за один виклик `runInAction`.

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

Спочатку `autorun` виводить `0 0`. Функція `finish` уже бачить нове значення `review.total` і присвоює `review.done` число `4`. Коли `runInAction` завершується, `autorun` виводить `4 4`. Проміжна пара `0 4` до консолі не потрапляє.

Усередині дії нові значення доступні відразу. Реакції чекають завершення зовнішньої дії. Якщо виникне виняток, попередні записи збережуться.

Усередині дії можна кілька разів читати [обчислюване значення](computed.md#when-the-cache-is-shared) й використовувати готовий результат. Змініть одну із залежностей, і наступне читання одразу врахує зміну.

| API                                                  | Коли використовувати                                                                               |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [`action(fn)` або `action(name, fn)`](api/action.md) | Обгорнути функцію для повторних викликів. Її читання не додадуть залежностей коду, що її викликає. |
| [`runInAction(fn)`](api/run-in-action.md)            | Виконати кілька змін одразу й отримати результат `fn`.                                             |
| [`transaction(fn)`](api/transaction.md)              | Згрупувати записи й далі відстежувати читання в коді, що викликає функцію.                         |
| [`untracked(fn)`](api/untracked.md)                  | Один раз прочитати значення без підписки.                                                          |
| [`action.bound`](api/action.md#action-bound)         | Передати метод як обробник події та зберегти `this`.                                               |

Якщо реакція викликає функцію, створену через `action`, вона не підписується на поля, які читає ця функція. Для методів, які [`makeAutoObservable`](api/make-auto-observable.md) визначає автоматично, поведінка залежить від місця виклику. В обробнику натискання метод виконується як дія. В обчислюваному гетері xmob враховує прочитані методом поля як залежності гетера.

## Що змінюється після await {#update-after-an-await}

Асинхронна дія завершується на першому `await`. Щоб згрупувати зміни після кожного `await`, використовуйте `runInAction`.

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

Після успішного завантаження реакція побачить статус `ready` разом із новим списком файлів. У разі помилки статус зміниться на `error`, а попередній список залишиться на місці.

Якщо викликати `loadFiles` двічі, перший запит може завершитися пізніше за другий і замінити свіжі дані застарілими. [Скасовуйте попередній запит у разі зміни пропса](reactions.md#restart-work-when-inputs-change) і перевіряйте `signal.aborted` перед оновленням списку.

## Як скасувати запит через flow {#cancel-a-flow}

Щоб завантаження можна було скасувати, передайте функцію-генератор у [`flow`](api/flow.md). У прикладі виклик `load(url)` повертає проміс із методом `cancel()`. З кожним продовженням генератора після `yield` xmob починає нову дію.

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

Функція `start(url)` повертає функцію скасування. Збережіть її під час запуску (`const cancel = start(url)`) і викличте `cancel()`, коли потрібно перервати завантаження.

Під час скасування xmob спочатку викликає `cancel()` у значення, переданого в `yield`, якщо такий метод є. Потім xmob виконує синхронну частину `finally`. Проміс `fetch` не має методу `cancel()`, тому в `finally` ми перериваємо HTTP-запит через `controller.abort()` і скидаємо `state.busy`.

Проміс `request` завершується з помилкою `FlowCancellationError`. У прикладі `isFlowCancellationError` допомагає відрізнити скасування від помилки завантаження.

Для методу класу задайте [`flow.bound`](api/flow.md#flow-bound), щоб зберегти `this`. Якщо TypeScript визначає результат виклику як генератор, [`flowResult(model.load())`](api/flow.md#flowresult) надасть йому тип промісу з можливістю скасування.

## Як знайти записи поза діями {#check-action-boundaries}

У режимі розробки викличте [`configure({ enforceActions: 'observed' })`](api/configure.md). Якщо ви зміните `review.total` напряму, доки на нього підписаний `autorun`, xmob виведе в консоль `Use action`. Значення поля при цьому зміниться. У першому прикладі обидва лічильники оновлюються через `runInAction`, тому попередження немає.

Виберіть `'always'`, щоб охопити й поля без підписників. Типове значення — `'never'`. У продакшен-збірці попереджень немає.

Налаштування діє на все середовище виконання. Якщо тест його змінює, після тесту відновіть попереднє значення.
