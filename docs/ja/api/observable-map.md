# observable.map

`observable.map<K, V>(initial?, options?)` は `ObservableMap<K, V>` を作ります。空で始めるか、文字列キーを持つオブジェクトやキーと値のペアのイテラブル（`IObservableMapInitialValues<K, V>`）を渡します。

ここでは `stock.get('tea')` がまだ存在しないキーを購読します。`coffee` を追加しても何も出力されません。`tea` を追加すると `3`、削除すると `undefined` が出力されます。

```ts
import { autorun, observable } from '@xmob/core';

const stock = observable.map<string, number>();
const stop = autorun(() => console.log(stock.get('tea'))); // undefined

stock.set('coffee', 4); // no output
stock.merge({ tea: 3 }); // 3
stock.replace({ tea: 3, coffee: 4 }); // only the order changed
stock.delete('tea'); // undefined
stop();
```

## 読み取りごとの追跡対象 {#methods-and-dependencies}

`ObservableMap` は `Map` を継承し、元のキーを保持します。既定では xmob が[値を再帰的に変換します](observable.md#options)。値もそのまま使う場合は `{ deep: false }` を渡します。

| 読み取り                                     | 再実行の条件                               |
| -------------------------------------------- | ------------------------------------------ |
| `get(key)`                                   | このキーの値が追加、変更、削除されたとき。 |
| `has(key)`                                   | キーが追加または削除されたとき。           |
| `size`, `keys()`                             | キーの構成や順序が変わったとき。           |
| `values()`、`entries()`、`forEach`、反復処理 | エントリーや反復順が変わったとき。         |

## merge と replace {#merge-and-replace}

- 部分更新には `merge(input)` を使います。指定したキーを追加または更新し、それ以外は残します。
- 一覧全体を渡す場合は `replace(input)` を使います。`input` にないキーは削除され、反復順も入力と同じになります。

どちらも `observable.map` と同じ入力を受け付け、書き込みをまとめて同じ Map を返します。例では `replace` で順序だけが変わるので `get('tea')` と `has('tea')` の購読者は動きません。値の集合だけが必要なら [`observable.set`](observable-set.md) を参照してください。
