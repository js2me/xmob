# observable.set

`observable.set<T>(initial?, options?)` は `ObservableSet<T>` を作ります。任意のイテラブル（`IObservableSetInitialValues<T>`）を渡すか、空で始められます。

```ts
import { autorun, observable } from '@xmob/core';

const selected = observable.set(['a']);
const stop = autorun(() => console.log([...selected].join(', '))); // a

selected.add('a'); // already present
selected.add('b'); // a, b
selected.replace(['b', 'c']); // b, c
stop();
```

## 更新を引き起こす変更 {#methods-and-tracking}

`ObservableSet` では `add`、`delete`、`clear` などの標準の `Set` メソッドを使えます。`'a'` をもう一度追加してもリアクションは実行されません。

`replace(iterable)` は 1 回のアクションで集合を空にして要素を追加し直し、同じ集合を返します。この例では `autorun` が `b, c` を 1 回出力します。もう一度 `selected.replace(['b', 'c'])` を呼ぶと、要素が同じでも再び `b, c` と表示されます。

`has(value)`、`size`、反復処理はどれも Set 全体を追跡します。`autorun` が `selected.has('a')` だけを調べていても、`'b'` を追加すると再実行されます。キーごとに購読するなら [`observable.map`](observable-map.md) を使います。

## 参照でオブジェクトを探す {#object-identity}

既定では xmob がプレーンオブジェクトの監視可能なコピーを保存するため、元の参照を渡した `rows.has(row)` は `false` を返します。ID を保存するか、`{ deep: false }` で元のオブジェクトを保持します。

```ts
import { observable } from '@xmob/core';

const row = { id: 1 };
const rows = observable.set([row], { deep: false });
console.log(rows.has(row)); // true
```
