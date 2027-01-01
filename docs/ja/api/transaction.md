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

## 読み取りの追跡とリアクションの実行タイミング {#tracking-and-timing}

[`autorun`](autorun.md) は `transaction` 経由でも `point.x` と `point.y` の変更を購読します。`runInAction` で合計を計算すると、この購読は作られません。

2 回目のトランザクションでは代入直後に `point.x` の新しい値を読めます。`autorun` は両方の座標が更新された後に再実行されるので、途中の `2` は出力されず、`5` と表示されます。

ネストしたトランザクションは 1 つにまとまります。リアクションが動くのは最も外側の処理が終わってからです。処理中の[計算値](computed.md#cache-lifetime)は以前の結果を再利用できます。

書き込みは即座に反映され、例外が発生しても残ります。`fn` が Promise を返す場合も、返した時点で一括更新は終わります。

開発時に [`enforceActions: 'always'`](configure.md) を指定すると、両方の座標について `Use action` と表示されます。警告を出さずに変更するには 2 回目の `transaction` を [`runInAction`](run-in-action.md) に置き換えます。
