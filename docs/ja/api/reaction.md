# reaction

`reaction(expression, effect, options?)` は `expression` の結果を監視します。結果が変わると xmob はアクションの中で `effect` を実行します。`reaction` は購読を解除する関数を返します。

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

リアクションが追跡するのは `doc.id` です。`doc.title` はエフェクトの中でしか読み取らないので、タイトルを変えてもエフェクトは実行されません。`doc.id` が変わると新旧の ID と現在のタイトルが表示されます。

## 監視する値とエフェクトの分け方 {#parameters-and-return-value}

- `expression(reader): T` は比較する値を返します。xmob はこの関数が同期的に読むフィールドを追跡します。追跡を止めるには `IReactionPublic` 型の引数 `reader` の `dispose()` を呼びます。
- `effect(next, previous, context)` は新旧の値を受け取ります。内部の読み取りは購読を作りません。`IReactionContext` 型の `context` で `dispose()` と [`onCleanup(fn)`](autorun.md#cleanup-example) が使えます。後処理は次のエフェクトの前と購読解除時に実行されます。`expression` の結果が等しければ、xmob は後処理もエフェクトも省きます。

例の `stop()` は `IReactionDisposer` 型の購読解除関数を呼び出します。既定ではリアクションを作成した[インジェクター](create-injector.md)の破棄時にも停止します。

## オプション {#options}

`IReactionOptions<T, Immediate>` は [`autorun` のオプション](autorun.md#options)（`name`、`signal`、`delay`、`scheduler`、`onError`、`manualCleanup`）に加え、エフェクトの実行を制御する 2 つの設定を持ちます。

- `fireImmediately` の既定値は `false` です。`fireImmediately: true` にすると初回の読み取りでもエフェクトを実行します。そのとき `previous` は `undefined` で、以降は前回の結果です。
- `equals(previous, next)` は既定で `Object.is` を使います。`true` を返すとエフェクトを省けます。ほかの組み込み比較関数は [`comparer`](comparer.md) にあります。

通常、xmob は購読の作成時に `expression` をすぐに呼びます。アクションやトランザクションの中では、一番外側のブロックが終わるまで初回の呼び出しを遅らせます。たとえば `runInAction` から呼んだ `transaction` の中で購読を作成すると、`runInAction` の終了時に `expression` が実行されます。`delay` と `scheduler` が影響するのは 2 回目以降です。

`onError` を指定しない場合、`expression` または `effect` で同期例外が発生すると、この `reaction` は停止し、例外が呼び出し元に伝わります。

## 個別フィールドの追跡 {#select-individual-fields}

`() => state.user` はオブジェクトの置き換えを追跡します。各フィールドの変更も追跡するには、式の中でそのフィールドを読みます。配列で返す場合は `comparer.shallow` で要素を比較します。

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
