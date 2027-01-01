# runInAction

`runInAction<T>(fn: () => T): T` は `fn` を[アクション](action.md)としてその場で一度呼び、`fn` の結果を返します。

```ts
import { autorun, observable, runInAction } from '@xmob/core';

const page = observable({ status: 'loading', title: '' });
const stop = autorun(() => console.log(page.status, page.title));

const title = await Promise.resolve('Changes');
const length = runInAction(() => {
  page.title = title;
  page.status = 'ready';
  return page.title.length;
}); // one update, "ready Changes"

stop();
console.log(length); // 7
```

`fn` 内では新しいタイトルをすぐに読めるので、`runInAction` は文字列 `Changes` の長さ `7` を返します。`autorun` は新しいステータス `ready` と一緒にタイトルを出力します。

## 変更が見えるタイミング {#timing}

`fn` 内では書き込んだ値をすぐに読めます。その読み取りは[追跡されません](untracked.md)。リアクションは最も外側の一括更新が終わるまで待ちます。例外が発生しても変更は残ります。

非同期関数が `await` に達して Promise を返すとアクションが終わります。結果を待ってから書き込みを `runInAction` で囲みます。[読み込み中やエラー時の処理](/ja/actions.md#update-after-an-await)も参照してください。

## 書き込みをまとめるほかの方法 {#related-calls}

- [`action(fn)`](action.md) は後で使える関数を返します。呼ぶたびに書き込みをまとめ、`fn` の中の読み取りを追跡から外します。
- [`transaction(fn)`](transaction.md) はその場で実行され、呼び出し側の読み取りの追跡も続きます。
