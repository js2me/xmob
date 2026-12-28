# コレクションとスナップショット {#collections-and-snapshots}

ファイル一覧では表示順を[配列](api/observable-array.md)で管理し、ID からファイルを探すのに [Map](api/observable-map.md)、選択中の ID を記録するのに [Set](api/observable-set.md) を使えます。`owner` のように名前の付いたフィルターにはプレーンオブジェクトが便利です。どれも直接変更できます。

## 配列を直接編集する {#arrays}

```ts
import { observable } from '@xmob/core';

const paths = observable.array(['one.ts', 'two.ts']);
paths.push('three.ts');
paths[0] = 'renamed.ts';
paths.splice(1, 1);
paths.remove('three.ts'); // true
const removed = paths.replace(['new.ts']); // ['renamed.ts']
console.log(removed, paths.length);
paths.clear();
```

`remove` は最初に一致した項目を削除し、見つかったかどうかを返します。ここでは `replace` が最後に残ったパス `renamed.ts` を `new.ts` に置き換えます。`replace` と `clear` はどちらも削除した項目を返します。

xmob は配列全体を追跡します。`paths[0]` を読んだリアクションは、別の位置が変わっても再実行されることがあります。`splice` などのメソッドは書き込みをまとめるので、リアクションが見るのは操作後の配列だけです。

## Map と Set はどの変更を通知するか {#maps-and-sets}

```ts
import { autorun, observable } from '@xmob/core';

const files = observable.map<string, { lines: number }>();
const selected = observable.set<string>();
const stop = autorun(() => console.log(files.get('a')?.lines));

files.set('b', { lines: 4 });
files.set('a', { lines: 2 });
files.get('a')!.lines++;
selected.add('a');
files.merge({ c: { lines: 5 } });
selected.replace(['b', 'c']);
stop();
```

`files.get('a')` の最初の読み取りは `undefined` を返し、そのキーを購読します。`b` を追加してもログには何も出ません。`a` を追加すると `2` が、その `lines` を変更すると `3` が出力されます。

| 読み取るもの                              | 更新のきっかけ                      |
| ----------------------------------------- | ----------------------------------- |
| `map.get(id)`                             | `id` に対応する値の追加、変更、削除 |
| `map.has(id)`                             | キーの追加または削除                |
| `map.size`, `map.keys()`                  | キーの構成や順序の変更              |
| `map.values()`、`map.entries()`、反復処理 | エントリーの変更や並べ替え          |
| `set.has(id)`、`set.size`、反復処理       | Set への要素の追加や削除            |

指定したキーだけを更新するには `map.merge(entries)` を使います。Map 全体のデータを渡すときは `map.replace(entries)` を使います。渡さなかったキーは削除され、順序も入力に合わせて変わります。順序だけが変わっても `get(id)` や `has(id)` の購読者には通知されません。既存のキーの値を置き換えると `get(id)` には影響しますが、`has(id)` は引き続き true です。

Set にプレーンオブジェクトを追加すると、監視用にラップされることがあります。元の参照で探しても見つからない場合は、ID を保存するか、`{ deep: false }` を指定して元のオブジェクトを保持します。

## 後から追加するフィールド {#dynamic-fields}

```ts
import { autorun, keys, observable, remove, set } from '@xmob/core';

const filters = observable<Record<string, string>>({});
const stop = autorun(() => console.log(keys(filters), filters.owner));
filters.owner = 'Ada';
set(filters, { state: 'open', owner: 'Lin' });
remove(filters, 'owner');
stop();
```

この `autorun` は `keys(filters)` と `filters.owner` の両方を読み取ります。`state` を追加するとキーの一覧が変わります。`filters.owner` しか読んでいないリアクションはこの追加に反応しません。`owner` があるかどうかだけを追跡するには `'owner' in filters` を読み取ります。`'Ada'` から `'Lin'` に変えても判定は true のままです。

[`keys`、`values`、`entries`](api/collection-helpers.md) は配列を返します。`get` は値を読み取り、`has` はキーの有無を調べます。`set` は 1 つまたは複数のフィールドを更新したり、Set に値を追加したりできます。`remove` はオブジェクトのフィールド、Map のエントリー、Set の要素を削除します。配列では指定位置の要素を削除して後続を詰めます。

## toJS でスナップショットを作る {#convert-to-plain-data}

```ts
import { observable, toJS } from '@xmob/core';

const selection = observable({ paths: new Set(['README.md']) });
const copy = toJS(selection);
selection.paths.add('index.ts');

console.log(copy.paths.size); // 1
console.log(JSON.stringify({ paths: [...copy.paths] }));
```

元の Set に `index.ts` を追加しても、スナップショットのパスは 1 件のままです。[`toJS`](api/to-js.md) はボックスと計算値から中身を取り出し、監視対象の配列、Map、Set をコピーします。監視対象のオブジェクトでは、自身が持つ列挙可能な文字列キーのプロパティをコピーします。Map のキーと監視対象外のオブジェクトは参照を保持し、監視対象のオブジェクト間の循環参照も保ちます。

JSON にするには必要なフィールドを選び、循環参照を解消し、Map と Set を受け取り側が扱える形式に変換します。ここでは `paths` を配列にします。ゲッターの結果が必要なら明示的に含めます。プロトタイプのメソッドや列挙できないアクセサーは出力されません。
