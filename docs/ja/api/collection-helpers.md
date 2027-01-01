# コレクションの操作 {#collection-helpers}

`@xmob/core` の関数を使うと、オブジェクト、配列、Map、Set を同じ書き方で読み書きできます。監視対象のコレクションでは xmob が[読み取りを追跡します](/ja/collections.md)。

```ts
import { entries, get, has, keys, observable, remove, set, values } from '@xmob/core';

const scores = observable.map<string, number>();
set(scores, { ada: 4, lin: 2 });
set(scores, 'ada', 5);
console.log(get(scores, 'ada'), has(scores, 'lin')); // 5 true

remove(scores, 'lin');
console.log(keys(scores), values(scores), entries(scores)); // ['ada'] [5] [['ada', 5]]
```

## keys、values、entries {#keys-values-and-entries}

`keys(target)`、`values(target)`、`entries(target)` はそれぞれ新しい配列を返します。要素がオブジェクトなら参照は元のままです。監視対象のデータを再帰的にコピーするには [`toJS`](to-js.md) を使います。

`entries` が返すペアの内容はコレクションの種類によって変わります。

| 対象         | ペア                                                        |
| ------------ | ----------------------------------------------------------- |
| オブジェクト | オブジェクト自身の列挙可能な文字列キーごとに `[key, value]` |
| 配列         | `[index, value]` のインデックスは数値                       |
| Map          | `[key, value]` のキーは元のまま                             |
| Set          | `[value, value]`                                            |

## get と has {#get-and-has}

- `get(target, key)` はオブジェクトのフィールド、配列の要素、Map の値を読み取ります。Map にキーがなければ `undefined` を返します。
- `has(target, key)` は値が `undefined` の場合でもキーの有無を判定できます。オブジェクトと配列では `in`、Map と Set では `has` を使います。

## set

- `set(target, key, value)` はフィールド、配列の要素、Map の値を 1 つ書き込みます。
- `set(target, record)` は `record` 自身の列挙可能な文字列キーのフィールドを、1 回の[アクション](action.md)で `target` にコピーします。たとえば `set(scores, { ada: 4, lin: 2 })` は Map に 2 件追加します。
- `set(setObject, value)` は Set に `value` を追加します。

戻り値の型はいずれも `void` です。クラスのインスタンスに監視可能なフィールドを追加するには [`extendObservable`](extend-observable.md) を使います。

## remove

`remove(target, key)` はプロパティ、Map のエントリ、Set の要素を削除します。戻り値の型は `void` です。配列の場合、第 2 引数はインデックスで、`splice(index, 1)` によってその位置の要素を 1 つ削除します。値が最初に一致した要素を削除するには [`array.remove(value)`](observable-array.md#additional-methods) を使います。
