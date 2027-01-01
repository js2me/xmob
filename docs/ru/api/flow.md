# flow

`flow(generator)` позволяет обновлять состояние после каждого асинхронного шага и отменять операцию. Передайте в `flow` синхронную функцию-генератор. В ответ вы получите функцию, которая при каждом вызове возвращает промис с методом `cancel()` (`CancellablePromise<T>`).

В примере `load` устанавливает флаг `page.busy` перед загрузкой заголовка. В блоке `finally` флаг сбрасывается и при успехе, и при ошибке, и при отмене.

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

Генератор получает аргументы и `this` из вызова `load`. xmob выполняет первый шаг до `yield` и каждое продолжение после `yield` как отдельные [действия](action.md).

Когда промис `source` возвращает строку `'Docs'`, она становится результатом выражения `yield source` и попадает в `page.title`. Генератор возвращает длину заголовка, поэтому результат `await load(...)` равен `4`.

Если промис `source` завершится с ошибкой, xmob передаст её в генератор как исключение на строке с `yield`. Если не перехватить исключение, промис `load(...)` завершится с той же ошибкой.

## Как отменить операцию {#cancellation}

Сохраните промис, который возвращает `load()`, и вызовите у него `cancel()`, пока операция не завершилась.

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

Если у промиса, которого ждёт генератор, есть метод `cancel()`, xmob вызывает его. Затем xmob выполняет синхронную часть `finally`, если такой блок есть. Промис `request` завершается с ошибкой `FlowCancellationError`. В примере обработчик распознаёт её через `isFlowCancellationError` и выводит `Cancelled`.

У промиса `fetch` нет метода `cancel()`. Чтобы остановить HTTP-запрос при отмене, используйте [`AbortController`](/ru/actions.md#cancel-a-flow).

## flow.bound

[`makeAutoObservable`](make-auto-observable.md) автоматически применяет `flow` к синхронным методам-генераторам. Если вы передаёте такой метод как обработчик события, привяжите его к экземпляру класса. Укажите `flow.bound` в [списке аннотаций](make-observable.md#annotations) или добавьте декоратор `@flowBound`. С декоратором `@flow` значение `this` зависит от способа вызова метода.

## flowResult

В примере ниже `makeAutoObservable` применяет `flow` к методу `load`. При вызове метода xmob возвращает промис, а TypeScript выводит тип генератора из объявления `*load()`. Используйте `flowResult`, чтобы указать TypeScript тип `CancellablePromise<T>`. Во время выполнения `flowResult` возвращает аргумент без изменений.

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
