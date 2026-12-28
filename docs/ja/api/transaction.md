# transaction

`transaction<T>(fn: () => T, context?): T` は書き込みをまとめながら読み取りの追跡を続けます。`context` を `this` として `fn` をすぐに呼び、結果を返します。

```ts
import { autorun, observable, transaction } from '@xmob/core';

const point = observable({ x: 0, y: 0 });
const stop = autorun(() => {
  const sum = transaction(() => point.x + point.y);
  console.log(sum); // 0, then 5
});

transaction(() => {
  point.x = 2;
  point.y = 3;
});
stop();
```

## 合計が 1 回だけ更新される理由 {#tracking-and-timing}

最初のトランザクションは外側の [`autorun`](autorun.md) のために `x` と `y` を読みます。次のトランザクションで両方の座標を変更すると、合計は `0` から `5` に直接変わります。

ネストしたトランザクションは 1 つにまとまります。リアクションが動くのは最も外側の処理が終わってからです。処理中の[計算値](computed.md#cache-lifetime)は以前の結果を再利用できます。

書き込みは即座に反映され、例外が発生しても残ります。`fn` が Promise を返す場合も、返した時点で一括更新は終わります。

トランザクション内でも[アクション外の書き込みの警告](configure.md)が有効です。更新をアクションにして読み取りを追跡しない場合は [`runInAction`](run-in-action.md) を使います。
