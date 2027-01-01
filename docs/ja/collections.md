# コレクションとスナップショット {#collections-and-snapshots}

インデックスでアクセスするには[配列](api/observable-array.md)、キーで検索するには [Map](api/observable-map.md)、重複しない値を保持するには [Set](api/observable-set.md) を使います。名前付きフィールドには通常のオブジェクトが適しています。いずれも直接変更できます。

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

`remove` は最初に一致した項目を削除して `true` を返します。見つからなければ `false` を返します。`replace` は一覧全体を置き換え、`clear` は一覧を空にします。どちらも削除した項目の配列を返します。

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

`map.get(id)` ではキーの作成前から購読できます。ほかのキーを変更してもこの購読に通知は届きません。

最初に `autorun` は `undefined` を出力します。キー `'b'` の追加では実行されません。キー `'a'` が追加されると `2` を出力し、`lines` を購読します。`lines++` の後は `3` が表示されます。

| 読み取るもの                              | 更新のきっかけ                                                                                           |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `map.get(id)`                             | `id` に対応する値の追加、変更、削除                                                                      |
| `map.has(id)`                             | キーの追加または削除                                                                                     |
| `map.size`, `map.keys()`                  | キーの構成や順序の変更                                                                                   |
| `map.values()`、`map.entries()`、反復処理 | エントリーの変更や並べ替え                                                                               |
| `set.has(id)`、`set.size`、反復処理       | Set への要素の追加、削除、[`replace`](api/observable-set.md#methods-and-tracking) による全要素の置き換え |

指定したキーだけを更新するには `map.merge(entries)` を使います。Map 全体のデータを渡すときは `map.replace(entries)` を使います。渡さなかったキーは削除され、順序も入力に合わせて変わります。

既定では xmob はプレーンオブジェクトを監視可能なコピーに変換して Set に保存するため、元のオブジェクトに対して `set.has` は `false` を返します。元の参照で探すには `{ deep: false }` を指定します。ID を保存する方法もあります。

## 後から追加するフィールド {#dynamic-fields}

フィールド名が決まっていない場合は、空の監視可能なオブジェクトを作成します。最初の代入前から `filters.owner` を購読できます。

```ts
import { autorun, keys, observable, remove, set } from '@xmob/core';

const filters = observable<Record<string, string>>({});
const stop = autorun(() => console.log(keys(filters), filters.owner));
filters.owner = 'Ada';
set(filters, { state: 'open', owner: 'Lin' });
remove(filters, 'owner');
stop();
```

`filters.owner` は値を、`'owner' in filters` はキーの有無を、`keys(filters)` はキーの集合を追跡します。別のキーの追加に反応するのは最後の式だけです。

[`keys`、`values`、`entries`](api/collection-helpers.md) は配列を返します。`get` は値を読み取り、`has` はキーの有無を調べます。`set` は 1 つまたは複数のフィールドを更新したり、Set に値を追加したりできます。`remove` はオブジェクトのフィールド、Map のエントリー、Set の要素を削除します。配列では指定位置の要素を削除して後続を詰めます。

## toJS でスナップショットを作る {#convert-to-plain-data}

現在の状態を保存するには [`toJS`](api/to-js.md) を呼びます。`selection.paths` に `'index.ts'` を追加しても、スナップショットに含まれるのは `'README.md'` だけです。

```ts
import { observable, toJS } from '@xmob/core';

const selection = observable({ paths: new Set(['README.md']) });
const copy = toJS(selection);
selection.paths.add('index.ts');

console.log(copy.paths.size); // 1
console.log(JSON.stringify({ paths: [...copy.paths] }));
```

`toJS` は `box` と `computed` から中身を取り出し、監視対象の配列、Map、Set をコピーします。オブジェクトでは自身が持つ列挙可能な文字列キーのフィールドをコピーします。循環参照は維持されます。Map のキーと監視対象外のオブジェクトは元の値とコピーで共有されます。

JSON にするには必要なフィールドを選び、循環参照を解消し、Map と Set を受け取り側が扱える形式に変換します。ゲッターの結果が必要なら明示的に含めます。プロトタイプのメソッドや列挙できないアクセサーは出力されません。
