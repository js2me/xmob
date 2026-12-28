# flow

`flow(generator)` перетворює синхронний генератор на функцію, що повертає `CancellablePromise<T>`. Кожен крок, зокрема й продовження після `yield`, виконується в окремій [дії](action.md).

Тут `load` позначає сторінку як зайняту до очікування. Коли надійде заголовок, наступна дія збереже його й скине `busy`. Результат промісу — кількість символів у заголовку.

```ts
import { flow, observable } from '@xmob/core';

const page = observable({ title: '', busy: false });
const load = flow(function* (
  source: Promise<string>,
): Generator<Promise<string>, number, string> {
  page.busy = true;
  try {
    page.title = yield source;
    return page.title.length;
  } finally {
    page.busy = false;
  }
});

const length = await load(Promise.resolve('Docs'));
console.log(length, page.title, page.busy); // 4 Docs false
```

## Як працюють yield і return {#parameters-and-result}

Генератор отримує аргументи й `this` виклику. Якщо проміс, переданий у `yield`, виконується, його значення стає результатом виразу. У разі відхилення генератор отримує виняток у точці `yield`. Значення типу `T` з `return` стає результатом зовнішнього промісу. Неперехоплена помилка відхиляє його.

## Як скасувати активний flow {#cancellation}

Викличте `cancel()` на промісі, який повернув flow. xmob викликає `cancel()` у поточного значення yield, якщо метод є, виконує синхронну частину `finally` й відхиляє проміс із `FlowCancellationError`. Для зупинки стандартного запиту `fetch` також потрібен [`AbortController`](/uk/actions.md#cancel-a-flow).

```ts
import { flow, isFlowCancellationError } from '@xmob/core';

const load = flow(function* () {
  yield Promise.resolve();
  return 'done';
});

const request = load();
request.cancel();
try {
  await request;
} catch (error) {
  if (!isFlowCancellationError(error)) throw error;
  console.log('Cancelled');
}
```

## flow.bound

[`makeAutoObservable`](make-auto-observable.md) автоматично розпізнає синхронні методи-генератори. Щоб передати метод як обробник зі збереженням `this`, задайте `flow.bound` в [мапі анотацій](make-observable.md#annotations) або `@flowBound` на методі. З `@flow` значення `this` залежить від виклику.

## flowResult

TypeScript може досі бачити метод-генератор, хоча xmob уже зробив його flow. Обгорніть виклик у `flowResult(result)` для отримання типу `CancellablePromise<T>`. Під час виконання `flowResult` повертає аргумент без змін, тож метод уже має бути flow.

```ts
import { flowResult, makeAutoObservable } from '@xmob/core';

class Tasks {
  constructor() {
    makeAutoObservable(this);
  }

  *load() {
    yield Promise.resolve();
    return 3;
  }
}

const request = flowResult(new Tasks().load());
console.log(await request); // 3
```
