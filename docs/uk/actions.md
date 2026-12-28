# Дії та асинхронний код {#actions-and-async-work}

Щоб оновити лічильник, спершу задайте загальну кількість файлів, чотири, а потім позначте всі чотири як перевірені. Об’єднайте обидва записи в одну [дію](api/action.md), і на екрані «0 з 0» одразу зміниться на «4 з 4».

## Що бачить реакція {#batch-writes}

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

`autorun` виведе `0 0`, а потім `4 4`. Усередині `finish` поле `review.total` уже дорівнює `4`. Реакція чекає на завершення зовнішнього виклику `runInAction`. Якщо посередині виникне виняток, уже внесені зміни збережуться.

Усередині дії можна кілька разів читати [обчислюване значення](computed.md#when-the-cache-is-shared) й використовувати готовий результат. Змініть одну із залежностей, і наступне читання одразу врахує зміну.

| API                                                  | Коли використовувати                                                                               |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [`action(fn)` або `action(name, fn)`](api/action.md) | Обгорнути функцію для повторних викликів. Її читання не додадуть залежностей коду, що її викликає. |
| [`runInAction(fn)`](api/run-in-action.md)            | Виконати кілька змін одразу й отримати результат `fn`.                                             |
| [`transaction(fn)`](api/transaction.md)              | Згрупувати записи й далі відстежувати читання в коді, що викликає функцію.                         |
| [`untracked(fn)`](api/untracked.md)                  | Один раз прочитати значення без підписки.                                                          |
| [`action.bound`](api/action.md#action-bound)         | Передати метод як обробник події та зберегти `this`.                                               |

Поведінка `makeAutoObservable` залежить від місця виклику. Метод, викликаний з обробника натискання, виконується як дія. Якщо його викликає гетер обчислюваної властивості, xmob відстежує прочитані методом поля як залежності гетера.

## Що змінюється після await {#update-after-an-await}

Щойно асинхронна функція доходить до `await`, вона повертає проміс. На цьому поточна дія завершується. У `loadFiles` можна одразу показати `loading`, а коли надійде відповідь, разом оновити список файлів і статус `ready`.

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

Якщо список залежить від пропса, попередній запит може завершитися останнім. [Скасуйте його, коли пропс зміниться](reactions.md#restart-work-when-inputs-change), і перевірте сигнал перед записом результату.

## Як скасувати запит через flow {#cancel-a-flow}

Обгорніть синхронний генератор у [`flow`](api/flow.md), щоб отримати функцію, яка повертає проміс із можливістю скасування. xmob виконує кожен крок як дію, зокрема й код після `yield`.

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

Виклик функції, яку повернув `start`, скасовує flow. xmob викликає `cancel()` у значення, переданого в `yield`, якщо воно має такий метод, виконує синхронний блок `finally` генератора й відхиляє проміс із `FlowCancellationError`. Проміс від `fetch` не має `cancel()`, тому в `finally` викликаємо `controller.abort()`, щоб зупинити HTTP-запит.

Для методу класу задайте `flow.bound`, щоб зберегти `this`. Якщо TypeScript досі бачить початковий тип результату генератора, `flowResult(model.load())` дасть тип промісу з можливістю скасування.

## Як знайти записи поза діями {#check-action-boundaries}

У режимі розробки [`configure({ enforceActions: 'observed' })`](api/configure.md) попереджає про зміни полів із підписниками поза дією. Виберіть `'always'`, щоб охопити й поля без підписників. Типове значення — `'never'`. Запис відбувається в усіх режимах. У робочій збірці попереджень немає.

Налаштування діє на все середовище виконання. Якщо тест його змінює, після тесту відновіть попереднє значення.
