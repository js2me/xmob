# flow

`flow(generator)` превращает синхронный генератор в функцию, которая возвращает `CancellablePromise<T>`. Каждый шаг выполняется в своём [действии](action.md), в том числе после `yield`.

Функция `load` сначала выставляет флаг `busy` и ждёт заголовка. Когда заголовок приходит, следующее действие записывает его и сбрасывает `busy`. Результатом промиса будет длина заголовка.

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

## Что происходит на yield и return {#parameters-and-result}

Генератор получает аргументы и `this` из вызова. Успешный результат промиса становится значением выражения `yield`. При ошибке генератор получает исключение на строке с `yield`. Через `return` он передаёт значение типа `T` во внешний промис. Если исключение не перехватить, внешний промис завершится с ошибкой.

## Как отменить операцию {#cancellation}

Вызовите `cancel()` у промиса, который вернул `flow`. Если у текущего значения из `yield` есть метод `cancel()`, xmob вызовет его. Затем выполнит синхронную часть `finally` и завершит промис с ошибкой `FlowCancellationError`. Чтобы прервать сам запрос `fetch`, понадобится ещё и [`AbortController`](/ru/actions.md#cancel-a-flow).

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

[`makeAutoObservable`](make-auto-observable.md) распознаёт методы-генераторы автоматически, если они синхронные. Для передачи метода в обработчик сохраните его `this` через `flow.bound` в [списке аннотаций](make-observable.md#annotations) или декоратор `@flowBound`. С `@flow` значение `this` зависит от вызова.

## flowResult

Иногда TypeScript по-прежнему видит метод-генератор, хотя xmob уже обернул его в `flow`. Передайте результат вызова в `flowResult(result)`, чтобы получить тип `CancellablePromise<T>`. Во время выполнения `flowResult` возвращает аргумент без изменений. Сам метод к этому моменту уже должен быть обёрнут в `flow`.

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
