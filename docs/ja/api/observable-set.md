# observable.set

`observable.set<T>(initial?, options?)` は `ObservableSet<T>` を作ります。任意のイテラブル（`IObservableSetInitialValues<T>`）を渡すか、空で始められます。同じ値は 1 つしか入らないので、`'a'` をもう一度追加しても選択は変わりません。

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

`ObservableSet` は `Set` を継承するので `add`、`delete`、`clear` は通常どおり使えます。選択全体を 1 つのアクションで置き換えるには `replace(iterable)` を呼びます。同じ Set が返ります。

`has(value)`、`size`、反復処理はどれも Set 全体を追跡します。`selected.has('a')` を調べる関数は `'b'` を追加したときにも再実行されることがあります。キーごとに購読するなら [`observable.map`](observable-map.md) を使います。

## 参照でオブジェクトを探す {#object-identity}

既定では xmob がプレーンオブジェクトの監視可能なコピーを保存する場合があります。その場合 `rows.has(row)` では元のオブジェクトは見つかりません。ID を保存するか、`{ deep: false }` で元のオブジェクトを保持してください。

```ts
import { observable } from '@xmob/core';

const row = { id: 1 };
const rows = observable.set([row], { deep: false });
console.log(rows.has(row)); // true
```
