# flow

`flow(generator)` は同期ジェネレーターを `CancellablePromise<T>` を返す関数に変換します。`yield` の後で再開するコードも含め、各ステップは別の[アクション](action.md)で実行されます。

例では `load` が待機前にページを処理中にします。タイトルが届くと次のアクションで保存して `busy` を解除します。Promise の結果はタイトルの文字数です。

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

## yield と return の動作 {#parameters-and-result}

ジェネレーターは呼び出し時の引数と `this` を受け取ります。`yield` に渡した Promise が解決されると、その値が式の結果になります。拒否されると `yield` の位置で例外が発生します。`return` で型 `T` の値を返すと外側の Promise がその値で解決されます。例外を処理しなかった場合、外側の Promise はその例外を理由に拒否されます。

## 進行中の flow をキャンセルする {#cancellation}

flow が返した Promise の `cancel()` を呼びます。xmob は現在待っている値に `cancel()` があればそれを呼び、`finally` の同期部分を実行して `FlowCancellationError` で Promise を拒否します。標準の `fetch` も止めるには [`AbortController`](/ja/actions.md#cancel-a-flow) を併用します。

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

[`makeAutoObservable`](make-auto-observable.md) は同期ジェネレーターメソッドを自動認識します。コールバックとして渡すときに元の `this` を保つには、[アノテーションのマップ](make-observable.md#annotations)で `flow.bound` を指定するかメソッドに `@flowBound` を付けます。`@flow` では `this` は呼び方で決まります。

## flowResult

xmob が flow に変換した後も TypeScript にはジェネレーターに見える場合があります。呼び出しを `flowResult(result)` で囲むと `CancellablePromise<T>` 型を得られます。実行時の `flowResult` は引数をそのまま返すため、メソッドはあらかじめ flow にしておく必要があります。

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
