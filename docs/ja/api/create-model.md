# createModel

`@xmob/core/model` の `createModel(Model, initialProps, options?)` を使うと、テストでモデルを実行したり、独自のレンダラーと組み合わせたりできます。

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

## 引数 {#parameters}

[`component`](component.md#parameters-and-result) に渡すのと同じモデルクラスと初期 props を順に渡します。`ModelOptions` で 1 つのインスタンスの依存先を差し替えられます。`injector` は `static injector` よりも優先されます。`providers` の登録は `static providers` の後に追加され、同じトークンの登録を上書きします。

既定ではモデルの作成時に購読を開始し、`onMount` を呼びます。`deferred: true` を指定してもコンストラクターはすぐに実行されます。購読と `onMount` を開始するには `scope.injector.activate()` を呼びます。有効化しなかった場合も、使い終わったら必ず `destroy()` を呼んでください。

## ModelScope

| メンバー        | 動作                                                                                 |
| --------------- | ------------------------------------------------------------------------------------ |
| `model`         | props が変わっても同じインスタンスです。                                             |
| `injector`      | モデル専用の[インジェクター](create-injector.md)です。                               |
| `update(props)` | 1 回のアクションですべての props を更新します。指定しなかったキーは削除されます。    |
| `destroy()`     | 中止シグナルを送り、購読を止めてプロバイダーを解放します。繰り返し呼んでも安全です。 |

有効化の前後でどのコールバックが実行されるかを確かめるには、[破棄されたレンダリングのテスト](/ja/testing.md#test-preparation-and-activation)を参照してください。
