# comparer

[`computed`](computed.md)、[`reaction`](reaction.md)、[`observable.box`](observable-box.md) の `equals` に比較関数を渡すと、どの変更で更新するかを決められます。

在庫の有無だけを表示するなら、補充が表示に影響するのは在庫切れのときだけです。`comparer.shallow` を使うと、配列が新しくても商品と在庫の有無が同じなら更新を省けます。

```ts
import { comparer, observable, reaction } from '@xmob/core';

const cart = observable({ item: 'tea', count: 1 });
const stop = reaction(
  () => [cart.item, cart.count > 0],
  ([item, available]) => console.log(item, available),
  { equals: comparer.shallow },
);

cart.count = 2; // same pair, no output
cart.count = 0; // tea false
stop();
```

## 比較方法を選ぶ {#functions}

4 つの関数はすべて `IEqualsComparer<T> = (previous: T, next: T) => boolean` を満たします。戻り値が `true` なら更新をスキップします。独自の比較関数も使えます。比較中の読み取りは[追跡されません](untracked.md)。

- `comparer.default`（`compareDefault`）は `Object.is` を使います。`NaN` 同士は等しいと判定し、`0` と `-0` は区別します。
- `comparer.identity`（`compareIdentity`）は `===` を使います。2 つの `NaN` は異なる値、正負のゼロは同じ値と判定します。
- `comparer.shallow`（`compareShallow`）は最初の階層だけを比較します。ネストしたオブジェクトは参照先が同じ場合に限り一致します。
- `comparer.structural`（`compareStructural`）はネストした値までたどって中身を比較します。

## コレクションの比較 {#collection-equality}

`shallow` と `structural` はオブジェクトを列挙可能な文字列キーで、配列を位置で比較します。Map と Set では反復順序も考慮します。構造比較でも、Map のキーがオブジェクトなら同じ参照が必要です。日付はタイムスタンプ、正規表現は文字列表現が同じなら一致します。

変更後のオブジェクトをそれ自身と比較しても、変更前の値はわかりません。必要なフィールドだけを返すか、上の例のように毎回新しいスナップショットを作ります。
