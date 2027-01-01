# when

`when` は判定関数が初めて `true` を返すのを待ちます。xmob は購読を解除してからハンドラーを呼ぶか、Promise を解決します。この例では接続を最大 1 秒待ちます。

```ts
import { observable, when } from '@xmob/core';

const connected = observable.box(false);
const ready = when(() => connected.get(), { timeout: 1000 });

connected.set(true);
await ready;
console.log('Connected');
```

## Promise またはコールバックで待つ {#signatures-and-return-values}

- `when(predicate, options?)` は `CancellablePromise<void>` を返します。条件の成立を `await` で待ちます。`cancel()` を呼ぶと Promise が拒否されます。
- `when(predicate, effect, options?)` は `IReactionDisposer` を返します。これを呼ぶとエフェクトを実行せずに待機を終了します。

`predicate: () => boolean` は開始時に実行され、読み取ったフィールドを購読します。最初から条件を満たしていればすぐに待機が終わります。`effect: () => void` は[アクション](action.md)内で 1 回だけ実行されます。

```ts
import { observable, when } from '@xmob/core';

const count = observable.box(2);
const stop = when(
  () => count.get() === 0,
  () => console.log('All done'),
);

count.set(0); // All done
count.set(1);
count.set(0); // no output
stop(); // safe after a match
```

## オプションとキャンセル {#options-and-cancellation}

`IWhenOptions` の `timeout` をミリ秒で指定すると待ち時間を制限できます。既定では制限はありません。`name`、`signal`、`onError`、`manualCleanup` も指定できます。[注入コンテキスト](inject.md)では、`manualCleanup: true` を指定しない限りインジェクターの破棄時に待機が終わります。

`when` が Promise を返す場合は `await` を `try/catch` で囲みます。`onError` を渡しても `predicate` の例外とタイムアウトエラーは `catch` で受け取ります。キャンセルやタイムアウトの理由はエラーメッセージで確認できます。

- `WHEN_CANCELLED` はコードが `promise.cancel()` を呼んだ場合です。
- `WHEN_ABORTED` は中断シグナルを受け取ったか、所有するインジェクターが破棄された場合です。
- `WHEN_TIMEOUT` は条件が成立する前に時間切れになった場合です。

`effect` を渡した場合、購読解除と中断のどちらも通知なしで待機を止めます。時間切れや同期例外は `onError(error)` に渡されます。指定しなければ xmob が例外を投げます。
