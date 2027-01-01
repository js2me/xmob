# makeAutoObservable

`makeAutoObservable(target, overrides?, options?)` は既存のオブジェクトに追跡を設定し、同じオブジェクトを返します。フィールドを初期化してから呼び出してください。

```ts
import { makeAutoObservable } from '@xmob/core';

class Cart {
  items: string[] = [];
  client = new AbortController();

  constructor() {
    makeAutoObservable(this, { client: false }, { autoBind: true });
  }

  get count() {
    return this.items.length;
  }

  add(name: string) {
    this.items.push(name);
  }
}

const cart = new Cart();
const add = cart.add;
add('Tea');
console.log(cart.count); // 1
```

`client: false` で `client` を監視対象から外しています。`autoBind: true` を指定したので、`add('Tea')` と呼んでも `this` は `cart` を指します。

## メンバーごとの処理 {#inference}

xmob はまずオブジェクト自身のプロパティを調べ、次にプロトタイプチェーンをたどります。

| メンバー                           | xmob の処理                                                                                                       |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| データフィールド                   | [監視可能](observable.md)にします。既定ではネストしたデータも含みます。                                           |
| ゲッター                           | [計算値](computed.md)を作ります。対応するセッターがあればアクションとして実行します。                             |
| メソッドまたは関数を持つフィールド | 追跡中の関数から呼ばれたときは読み取りの追跡を続けます。それ以外の場合は[アクション](action.md)として実行します。 |
| 同期ジェネレーター                 | [`flow`](flow.md) でラップし、キャンセル可能な Promise を返すようにします。                                       |

たとえば計算用ゲッターが自動判定されたメソッドを呼ぶと、そのメソッドが読み取るフィールドもゲッターの依存先になります。これらの読み取りを除外するには、メソッドに `action` を明示します。

既定では、xmob はフィールドに格納した関数の差し替えも追跡します。`row.render` を差し替えると、`autorun(() => row.render())` が再実行され、新しい関数が読み取るフィールドを追跡します。`autoBind: true` でインスタンスにバインドされるのは初期の関数だけです。

## 既定の動作を変える {#overrides-and-options}

- `overrides` には例外だけを [`AnnotationsMap<T>`](make-observable.md#annotations) で指定します。対象から外すには `false`、元の参照を保ちながら値の差し替えを追跡するには `observable.ref` を使います。
- `options`（[`CreateObservableOptions`](observable.md#options)）に `autoBind: true` を指定するとコールバック内でも `this` を維持できます。`deep: false` にすると自動判定されたフィールドは代入された値を変換せずに保持します。

`makeAutoObservable` は `Object.seal` や `Object.freeze` でオブジェクトを拡張できなくする前に呼びます。メンバーごとに自分で指定するには [`makeObservable`](make-observable.md) を使います。後からキーを追加・削除する場合は最初から [`observable.object`](observable.md#observable-object) を使います。
