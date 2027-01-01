# configure

開発中に監視対象の値を直接変更すると、xmob が `Use action` という警告を表示するように設定できます。本番ビルドでは検査しません。

```ts
import { configure, observable, runInAction } from '@xmob/core';

const count = observable.box(0);
configure({ enforceActions: 'always' });
try {
  count.set(1);
  console.log(count.get()); // 1

  runInAction(() => count.set(2));
  console.log(count.get()); // 2
} finally {
  configure({ enforceActions: 'never' });
}
```

`count.set(1)` の後、コンソールに `Use action` と表示され、`count.get()` は `1` を返します。[`runInAction`](run-in-action.md) でカウンターを `2` に変更すると、警告は出ません。

`runInAction` を [`transaction`](transaction.md) に置き換えると、2 回目の変更でも警告が出ます。トランザクションはリアクションの実行を遅らせますが、xmob はカウンターの変更を毎回検査します。

## enforceActions

`configure(options): void` は省略可能なプロパティ `enforceActions` を持つオブジェクトを受け取ります。

| モード       | 値を直接変更したときの警告           |
| ------------ | ------------------------------------ |
| `'never'`    | 警告しません。これが既定値です。     |
| `'observed'` | 購読者がいる場合だけ警告します。     |
| `'always'`   | 購読者がいない場合も毎回警告します。 |

一度だけの変更には `runInAction` を使います。ボタンを押すたびにカウンターを増やすには [`action`](action.md) でハンドラーを作成します。

同じ xmob インスタンスの全ストアで設定を共有します。`configure({})` を呼んでも設定はリセットされません。

テストでモードを変更した場合は `finally` で元の値に戻します。例のように `'never'` を指定するのは、テスト前に警告が無効だった場合だけです。
