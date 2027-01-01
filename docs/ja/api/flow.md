# flow

`flow(generator)` を使うと非同期処理の各ステップで状態を更新したり、処理を取り消したりできます。`flow` に同期ジェネレーター関数を渡すと、呼び出しごとに `cancel()` を持つ Promise（`CancellablePromise<T>`）を返す関数が得られます。

この例の `load` はタイトルの取得前に `page.busy` を設定します。成功時もエラー時もキャンセル時も、`finally` でフラグをリセットします。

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

ジェネレーターは `load` に渡された引数と `this` を受け取ります。最初の `yield` までの処理と各 `yield` の後に再開する処理は別々の[アクション](action.md)として実行されます。

Promise `source` が返した文字列 `'Docs'` が `yield source` の結果となり、`page.title` に代入されます。ジェネレーターはタイトルの長さを返すので、`await load(...)` の結果は `4` です。

`source` が拒否されると `yield` の位置で例外が発生します。処理しなければ `load(...)` の Promise も同じエラーで拒否されます。

## 進行中の flow をキャンセルする {#cancellation}

`load()` が返す Promise を保存し、完了する前に `cancel()` を呼びます。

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

待機中の Promise に `cancel()` があれば、xmob はそれを呼びます。次に `finally` の同期部分を実行して `request` を `FlowCancellationError` で拒否します。例のハンドラーは `isFlowCancellationError` で判別し、`Cancelled` と出力します。標準の `fetch` も止めるには [`AbortController`](/ja/actions.md#cancel-a-flow) を併用します。

## flow.bound

[`makeAutoObservable`](make-auto-observable.md) は同期ジェネレーターメソッドを自動認識します。コールバックとして渡すときに元の `this` を保つには、[アノテーションのマップ](make-observable.md#annotations)で `flow.bound` を指定するかメソッドに `@flowBound` を付けます。`@flow` では `this` は呼び方で決まります。

## flowResult

この例では `makeAutoObservable` が `load` に `flow` を適用します。xmob は Promise を返しますが、TypeScript は `*load()` の宣言からジェネレーター型を推論します。`flowResult` で `CancellablePromise<T>` 型を指定できます。実行時の `flowResult` は引数をそのまま返します。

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
