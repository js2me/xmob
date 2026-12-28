# toJS

`toJS(value)` は監視対象のデータを通常の JavaScript オブジェクトやコレクションにコピーします。次の例では、カートのコピーを取った後で商品名を変えて ID を追加しても、コピーの中身は変わりません。

```ts
import { observable, toJS } from '@xmob/core';

const cart = observable({ items: [{ name: 'Tea' }], ids: new Set([1]) });
const snapshot = toJS(cart);

cart.items[0].name = 'Coffee';
cart.ids.add(2);
console.log(snapshot.items[0].name, snapshot.ids.size); // Tea 1
```

## コピーの対象 {#return-value}

| 入力                                                     | 結果                                                                   |
| -------------------------------------------------------- | ---------------------------------------------------------------------- |
| [ボックス](observable-box.md)または[計算値](computed.md) | `get()` の結果に同じコピーの規則を適用したもの                         |
| 監視可能なオブジェクトまたはクラスのインスタンス         | 文字列キーを持つ自身の列挙可能なプロパティを含むプレーンオブジェクト   |
| 監視可能な配列                                           | 長さが同じ新しい配列。空のスロットの位置も変わりません                 |
| 監視可能な Map                                           | 元のキーとコピーした値を持つ標準の `Map`                               |
| 監視可能な Set                                           | コピーした値を持つ標準の `Set`                                         |
| 監視対象外の値                                           | 元の値。ネストしたオブジェクトでも `toJS` はそれ以上中をたどりません。 |

TypeScript は `toJS(value: IComputedValue<T>)` の戻り値を `T` と推論し、それ以外では入力の型を保ちます。クラスのインスタンスでは、型に含まれるプロトタイプのメソッドや列挙できないゲッターがコピーには存在しないことがあります。データの書き出しに必要なゲッターは個別に読み取ってください。

## コピー後も共有される参照 {#shared-references}

2 つのフィールドが同じ監視対象のオブジェクトを指していれば、コピー先の両フィールドも同じコピーを指します。循環参照も保たれます。次の `file` のように [`observable.ref`](observable.md#observable-ref) で保存したプレーンオブジェクトはコピー元と共有されます。

```ts
import { observable, toJS } from '@xmob/core';

const file = { name: 'notes.md' };
const state = observable({ file }, { file: observable.ref });
console.log(toJS(state).file === file); // true
```

`JSON.stringify` を呼び出す前に、Map、Set、循環参照を JSON でどう表すか決めておきます。
