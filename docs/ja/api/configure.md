# configure

`configure({ enforceActions? }): void` は開発中に[アクション](action.md)外の書き込みに警告する条件を指定します。同じランタイムの全ストアに適用されます。

```ts
import { configure, observable, runInAction } from '@xmob/core';

const count = observable.box(0);
configure({ enforceActions: 'always' });
try {
  runInAction(() => count.set(1));
  console.log(count.get()); // 1
} finally {
  configure({ enforceActions: 'never' });
}
```

## enforceActions

| 値           | 警告が出る条件                                                 |
| ------------ | -------------------------------------------------------------- |
| `'never'`    | 警告なし。これが既定値です。                                   |
| `'observed'` | アクション外で購読者のいる値を変更したとき。                   |
| `'always'`   | 購読者の有無を問わずアクション外で監視可能な値を変更したとき。 |

警告が出ても書き込みは実行されます。本番ビルドでは検査しません。`{}` を渡しても現在の設定が残るため、テスト後は元の値を明示的に設定します。例では `finally` で既定値に戻します。

繰り返し使う関数は [`action`](action.md) で囲み、一度だけの更新には [`runInAction`](run-in-action.md) を使います。[`transaction`](transaction.md) だけでは警告の対象になります。
