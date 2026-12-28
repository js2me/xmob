# アクションと非同期処理 {#actions-and-async-work}

この進捗表示を更新するには、総数を 4 にしてから 4 件すべてを確認済みにします。2 つの書き込みを 1 つの[アクション](api/action.md)にまとめると、画面は 0/0 から 4/4 に直接切り替わります。

## リアクションから見える値 {#batch-writes}

```ts
import { action, autorun, observable, runInAction } from '@xmob/core';

const review = observable({ done: 0, total: 0 });
const stop = autorun(() => console.log(review.done, review.total));
const finish = action(() => {
  review.done = review.total;
});

runInAction(() => {
  review.total = 4;
  finish();
});
stop();
```

`autorun` が出力するのは `0 0` と `4 4` です。`finish` の中で `review.total` はすでに `4` ですが、リアクションは外側の `runInAction` が終わるまで待ちます。途中で例外が発生しても、それまでの書き込みは残ります。

アクションの中で[計算値](computed.md#when-the-cache-is-shared)を何度も読み取ると、結果を再利用できます。入力の 1 つを変更すれば、次の読み取りですぐに新しい結果が得られます。

| API                                                     | 使いどころ                                                                       |
| ------------------------------------------------------- | -------------------------------------------------------------------------------- |
| [`action(fn)` または `action(name, fn)`](api/action.md) | 繰り返し使う関数をラップする。内部の読み取りは呼び出し側の依存関係に加わらない。 |
| [`runInAction(fn)`](api/run-in-action.md)               | 今すぐ変更をまとめて行い、`fn` の戻り値を受け取る。                              |
| [`transaction(fn)`](api/transaction.md)                 | 書き込みをまとめながら、呼び出し側で読み取りを追跡し続ける。                     |
| [`untracked(fn)`](api/untracked.md)                     | 購読せずに値を一度だけ読み取る。                                                 |
| [`action.bound`](api/action.md#action-bound)            | `this` を保ったまま、メソッドをイベントハンドラーとして渡す。                    |

`makeAutoObservable` は呼び出し元に応じて動作を変えます。クリックハンドラーから呼んだメソッドはアクションになります。計算用ゲッターから呼ぶと、メソッドが読んだフィールドをゲッターの依存関係として追跡します。

## await の後で変わること {#update-after-an-await}

非同期関数は `await` に達すると Promise を返します。ここで現在のアクションが終わります。`loadFiles` ではまず `loading` を表示し、レスポンスが届いたら一覧とステータス `ready` をまとめて更新できます。

```ts
import { observable, runInAction } from '@xmob/core';

const review = observable({ files: [] as string[], status: 'idle' });

export async function loadFiles(load: () => Promise<string[]>) {
  runInAction(() => {
    review.status = 'loading';
  });
  try {
    const files = await load();
    runInAction(() => {
      review.files = files;
      review.status = 'ready';
    });
  } catch (error) {
    runInAction(() => {
      review.status = 'error';
    });
    throw error;
  }
}
```

ファイル一覧が props に依存すると、古いリクエストが後から完了することがあります。[props が変わったら前のリクエストを取り消し](reactions.md#restart-work-when-inputs-change)、結果を書き込む直前にもシグナルを確認します。

## flow でリクエストを取り消す {#cancel-a-flow}

同期ジェネレーターを [`flow`](api/flow.md) でラップすると、キャンセル可能な Promise を返す関数が得られます。`yield` の後に再開するコードも含め、xmob は各ステップをアクションとして実行します。

```ts
import { flow, isFlowCancellationError, observable } from '@xmob/core';

const state = observable({ text: '', busy: false });

const load = flow(function* (url: string): Generator<Promise<string>, void, string> {
  const controller = new AbortController();
  state.busy = true;
  try {
    state.text = yield fetch(url, { signal: controller.signal }).then((res) => res.text());
  } finally {
    controller.abort();
    state.busy = false;
  }
});

export function start(url: string) {
  const request = load(url);
  request.catch((error) => {
    if (!isFlowCancellationError(error)) console.error(error);
  });
  return () => request.cancel();
}
```

`start` の戻り値の関数を呼ぶと flow がキャンセルされます。`yield` に渡した値に `cancel()` があれば、xmob はそれを呼び、ジェネレーターの同期的な `finally` を実行して、`FlowCancellationError` で Promise を拒否します。`fetch` の Promise には `cancel()` がないため、`finally` で `controller.abort()` を呼び、HTTP リクエストを中断しています。

クラスのメソッドなら `flow.bound` で `this` を保持できます。TypeScript が元のジェネレーターの戻り値の型を示す場合、`flowResult(model.load())` でキャンセル可能な Promise の型を取得できます。

## アクション外の書き込みを見つける {#check-action-boundaries}

開発時に [`configure({ enforceActions: 'observed' })`](api/configure.md) を指定すると、購読者がいるフィールドをアクション外で変更した際に警告が出ます。購読者がいないフィールドも対象にするには `'always'` を使います。既定値は `'never'` です。どのモードでも書き込みは実行され、本番ビルドでは警告は出ません。

この設定はランタイム全体に適用されます。テストで変更した場合は終了時に元の値に戻してください。
