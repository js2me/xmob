# reaction

`reaction(expression, effect, options?)` は `expression` の結果を監視します。結果が変わると xmob はアクションの中で `effect` を実行します。

ログの出力を決めるのは `doc.id` だけです。タイトルだけ変えても出力はありません。文書 `2` に切り替えると両方の ID と最新のタイトルが出力されます。

```ts
import { observable, reaction } from '@xmob/core';

const doc = observable({ id: 1, title: 'Draft' });
const stop = reaction(
  () => doc.id,
  (id, previous) => console.log(previous, id, doc.title),
);

doc.title = 'Published'; // only the effect reads the title
doc.id = 2; // 1 2 Published
stop();
```

## 監視する値とエフェクトの分け方 {#parameters-and-return-value}

- `expression(reader): T` は依存する値を同期的に読み取り、比較する値を返します。追跡を止めるには引数 `IReactionPublic` の `reader.dispose()` を呼びます。
- `effect(next, previous, context)` は新旧の値を受け取ります。内部の読み取りは購読を作りません。引数 `IReactionContext` で `dispose()` と [`onCleanup(fn)`](autorun.md#cleanup-example) が使えます。終了処理は次のエフェクトの前と購読解除時に実行されます。値が等しければ現在のエフェクトは続きます。
- 戻り値の `IReactionDisposer` を呼ぶと停止します。既定ではリアクションを作成した[インジェクター](create-injector.md)の破棄時にも停止します。

## オプション {#options}

`IReactionOptions<T, Immediate>` は [`autorun` のオプション](autorun.md#options)（`name`、`signal`、`delay`、`scheduler`、`onError`、`manualCleanup`）に加え、エフェクトの実行を制御する 2 つの設定を持ちます。

- `fireImmediately` の既定値は `false` です。`true` にすると初回の読み取りでもエフェクトを実行します。そのとき `previous` は `undefined` で、以降は前回の結果です。
- `equals(previous, next)` は既定で `Object.is` を使います。`true` を返すとエフェクトを省けます。ほかの組み込み比較関数は [`comparer`](comparer.md) にあります。

所有者が有効になると、現在の一括更新の終了時に初回の読み取りが行われます。`delay` と `scheduler` が影響するのは 2 回目以降です。

## ユーザーオブジェクトを置き換えても名前を追跡する {#select-individual-fields}

`() => state.user` が追跡するのはユーザーオブジェクトの置き換えです。名前の編集に反応するには `first` と `last` を読みます。毎回新しい配列を作るので、`comparer.shallow` で姓名を比較します。別の Ada Lovelace オブジェクトに置き換えてもログは出ません。

```ts
import { comparer, observable, reaction } from '@xmob/core';

const state = observable({ user: { first: 'Ada', last: 'Lovelace' } });
const stop = reaction(
  () => [state.user.first, state.user.last],
  (names) => console.log(names.join(' ')),
  { equals: comparer.shallow, fireImmediately: true },
); // Ada Lovelace

state.user = { first: 'Ada', last: 'Lovelace' }; // no output
state.user.last = 'Byron'; // Ada Byron
stop();
```

結果をほかのコードで読むなら [`computed`](computed.md) を使います。エフェクトが自分の入力を変更し続ける場合は [xmob 2](/ja/errors/2.md) を参照してください。更新を自分で予約するレンダラーには [`Reaction` クラス](reaction-class.md)を使います。
