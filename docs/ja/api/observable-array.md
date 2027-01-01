# observable.array

`observable.array<T>(initial?, options?)` は `IObservableArray<T>` を作ります。`readonly` の配列を渡すことも、空の配列から始めることもできます。インデックス、反復処理、標準の配列メソッドは通常どおり使えます。

```ts
import { observable } from '@xmob/core';

const queue = observable.array(['a', 'b', 'a']);
console.log(queue.remove('a')); // true
console.log(queue.replace(['c'])); // ['b', 'a']
console.log(queue.clear()); // ['c']
```

## 要素を 1 つ削除する、一覧を入れ替える {#additional-methods}

| メソッド                 | 結果                                                                                         |
| ------------------------ | -------------------------------------------------------------------------------------------- |
| `remove(value): boolean` | `indexOf` で最初の一致を探します。削除できたら `true`、見つからなければ `false` を返します。 |
| `replace(values): T[]`   | 配列自体を保ち、中身を入れ替えて元の要素を返します。                                         |
| `clear(): T[]`           | 全要素を削除し、削除した要素を返します。                                                     |

## 読み取り側が再実行される条件 {#tracking}

xmob は配列全体を追跡します。`queue[0]` や `queue.length` を読む関数は `queue[1]` を変えたときにも再実行されることがあります。`push` や `splice` は書き込みをまとめます。キーごとに購読するには [`observable.map`](observable-map.md) を使います。

既定ではプレーンオブジェクトとコレクションを配列に入れるときに監視可能にします。渡したオブジェクトと保存されたオブジェクトが異なる場合、`remove` には保存された参照を渡します。元の参照を保つには `{ deep: false }` を指定します。

[`observable(array)`](observable.md) も同じ種類の配列を作ります。位置を指定して削除するには [`remove(array, index)`](collection-helpers.md#remove) を呼びます。
