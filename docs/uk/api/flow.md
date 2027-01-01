# flow

`flow(generator)` перетворює синхронний генератор на функцію, що повертає `CancellablePromise<T>`. Кожен крок, зокрема й продовження після `yield`, виконується в окремій [дії](action.md).

У прикладі `load` установлює прапорець `page.busy` перед завантаженням заголовка. Блок `finally` скидає його і в разі успіху, і в разі помилки чи скасування.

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

Генератор отримує аргументи й `this` з виклику `load`. Коли проміс `source` повертає рядок `'Docs'`, він стає результатом виразу `yield source` й потрапляє в `page.title`. Генератор повертає довжину заголовка, тому результат `await load(...)` дорівнює `4`.

Якщо проміс `source` завершиться з помилкою, xmob передасть її в генератор як виняток на рядку з `yield`. Якщо не перехопити виняток, проміс `load(...)` завершиться з тією самою помилкою.

## Як скасувати активний flow {#cancellation}

Збережіть проміс, який повертає `load()`, і викличте його метод `cancel()`, доки операція не завершилась.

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

Якщо проміс, на який чекає генератор, має метод `cancel()`, xmob його викликає. Потім xmob виконує синхронну частину `finally`, якщо такий блок є. Проміс `request` завершується з помилкою `FlowCancellationError`. У прикладі обробник розпізнає її через `isFlowCancellationError` і виводить `Cancelled`. Для скасування звичайного запиту `fetch` потрібен також [`AbortController`](/uk/actions.md#cancel-a-flow).

## flow.bound

[`makeAutoObservable`](make-auto-observable.md) автоматично розпізнає синхронні методи-генератори. Щоб передати метод як обробник зі збереженням `this`, задайте `flow.bound` в [мапі анотацій](make-observable.md#annotations) або `@flowBound` на методі. З `@flow` значення `this` залежить від виклику.

## flowResult

У прикладі нижче `makeAutoObservable` застосовує `flow` до методу `load`. Під час виклику методу xmob повертає проміс, а TypeScript виводить тип генератора з оголошення `*load()`. Використовуйте `flowResult`, щоб указати TypeScript тип `CancellablePromise<T>`. Під час виконання `flowResult` повертає аргумент без змін.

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
