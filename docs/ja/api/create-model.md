# createModel

`@xmob/core/model` の `createModel(Model, initialProps, options?)` はテストや独自のレンダラー向けに JSX なしでモデルを作成し、`ModelScope` オブジェクトを返します。

`deferred: true` を使うと、マウント前に props が変わった場合に購読者が受け取る値をテストできます。

```ts
import { autorun } from '@xmob/core';
import { createModel } from '@xmob/core/model';

class DocumentTitle {
  constructor(readonly props: { title: string }) {
    autorun(() => console.log(props.title));
  }
}

const scope = createModel(DocumentTitle, { title: 'Draft' }, { deferred: true });
scope.update({ title: 'Review' });
scope.injector.activate(); // Review
scope.update({ title: 'Published' }); // Published
scope.destroy();
```

`activate()` の前に新しいタイトルを渡したので、最初の `autorun` は `Review` を出力します。次の更新後には `Published` と表示されます。

## 引数 {#parameters}

[`component`](component.md#parameters-and-result) と同じモデルクラスと初期 props を順に渡します。第 3 引数 `ModelOptions` で依存先と購読の開始時点を設定できます。

- `injector` で親インジェクターを指定します。
- `providers` はフィールドの初期化とコンストラクターの実行より前にローカルの依存先を登録します。テストで依存先を差し替えるときに使います。
- `deferred: true` を指定すると、購読の開始と [`onMount`](component.md#lifetime) の呼び出しを `scope.injector.activate()` まで遅らせます。既定ではすぐに開始します。コンストラクターは常にモデル作成時に実行されます。

## ModelScope

| メンバー        | 動作                                                                                 |
| --------------- | ------------------------------------------------------------------------------------ |
| `model`         | props が変わっても同じインスタンスです。                                             |
| `injector`      | モデル専用の[インジェクター](create-injector.md)です。                               |
| `update(props)` | 1 回のアクションですべての props を更新します。指定しなかったキーは削除されます。    |
| `destroy()`     | 中止シグナルを送り、購読を止めてプロバイダーを解放します。繰り返し呼んでも安全です。 |

[`component`](component.md) を使う場合は、アンマウント時に xmob がモデルのインジェクターを破棄します。上の例では直接モデルを作成したので、最後に `scope.destroy()` を呼びます。[レンダリングをキャンセルするテスト](/ja/testing.md#test-preparation-and-activation)でモデルを一度も有効化しなかった場合も同様です。
