# アクションと非同期処理 {#actions-and-async-work}

関連する書き込みを [アクション](api/action.md)にまとめると、リアクションに途中の値が渡りません。たとえば 2 つのカウンターを同時に更新すると、1 回のリアクションで両方の新しい値を取得できます。

## リアクションから見える値 {#batch-writes}

`review.total` はファイルの総数、`review.done` は確認済みのファイル数です。1 回の `runInAction` で両方のカウンターを更新します。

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

最初に `autorun` は `0 0` を出力します。`finish` はすでに更新された `review.total` を読めるので、`review.done` に `4` を代入します。`runInAction` が終わると `autorun` は `4 4` を出力します。途中の `0 4` は表示されません。

アクションが別のアクションを呼んだ場合、リアクションは一番外側のアクションが終わるまで待ちます。例外が発生しても、それまでの変更は残ります。

同じアクションで[計算値](computed.md#when-the-cache-is-shared)を何度も読むと、xmob はキャッシュを使います。元のデータが変わると、次の読み取り時に再計算が必要かどうかを確認します。

| API                                                     | 使いどころ                                                                       |
| ------------------------------------------------------- | -------------------------------------------------------------------------------- |
| [`action(fn)` または `action(name, fn)`](api/action.md) | 繰り返し使う関数をラップする。内部の読み取りは呼び出し側の依存関係に加わらない。 |
| [`runInAction(fn)`](api/run-in-action.md)               | 今すぐ変更をまとめて行い、`fn` の戻り値を受け取る。                              |
| [`transaction(fn)`](api/transaction.md)                 | 書き込みをまとめながら、呼び出し側で読み取りを追跡し続ける。                     |
| [`untracked(fn)`](api/untracked.md)                     | 購読せずに値を一度だけ読み取る。                                                 |
| [`action.bound`](api/action.md#action-bound)            | `this` を保ったまま、メソッドをイベントハンドラーとして渡す。                    |

リアクションから `action` で作成した関数を呼んでも、その関数が読むフィールドは購読しません。[`makeAutoObservable`](api/make-auto-observable.md) が自動で判定したメソッドは呼び出し元によって動作が変わります。クリックハンドラーから呼ぶとアクションになります。計算用ゲッターから呼ぶと、メソッドが読んだフィールドをゲッターの依存関係として追跡します。

## await の後で変わること {#update-after-an-await}

最初の `await` で非同期関数が Promise を返すと、アクションが終了します。読み込み後は新たに `runInAction` を呼び、ファイル一覧とステータスを更新します。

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

読み込みが成功するとリアクションは `ready` と新しいファイル一覧を一緒に受け取ります。失敗した場合、ステータスは `error` に変わり、以前の一覧が残ります。

`loadFiles` を 2 回呼ぶと、最初のリクエストが後から完了して古いデータで上書きすることがあります。[props の変更時に前のリクエストをキャンセル](reactions.md#restart-work-when-inputs-change)し、一覧を更新する前に `signal.aborted` を確認します。

## flow でリクエストを取り消す {#cancel-a-flow}

読み込みを中止できるようにするには、ジェネレーター関数を [`flow`](api/flow.md) に渡します。この例では `load(url)` が `cancel()` メソッドを持つ Promise を返します。`yield` の後にジェネレーターが再開するたびに、xmob は新しいアクションを開始します。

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

`start(url)` はキャンセル用の関数を返します。開始時に `const cancel = start(url)` で保存し、中止するときに `cancel()` を呼びます。

キャンセル時に xmob はまず `yield` に渡した値に `cancel()` があればそれを呼び、続いて `finally` の同期部分を実行します。`fetch` の Promise には `cancel()` がないため、`finally` 内で `controller.abort()` を使って HTTP リクエストを中断し、`state.busy` をリセットします。

Promise `request` は `FlowCancellationError` で拒否されます。`isFlowCancellationError` でキャンセルと読み込みエラーを区別できます。

クラスのメソッドで `this` を保持するには [`flow.bound`](api/flow.md#flow-bound) を使います。TypeScript が戻り値をジェネレーターと推論する場合、[`flowResult(model.load())`](api/flow.md#flowresult) でキャンセル可能な Promise の型を取得できます。

## アクション外の書き込みを見つける {#check-action-boundaries}

開発時に [`configure({ enforceActions: 'observed' })`](api/configure.md) を指定します。`autorun` が購読している `review.total` を直接変更すると、コンソールに `Use action` と表示されます。値は更新されます。最初の例は `runInAction` で両方のカウンターを更新するので警告は出ません。

購読者がいないフィールドも対象にするには `'always'` を指定します。既定では警告は無効（`'never'`）です。本番ビルドでは検査しません。

同じ xmob インスタンスの全ストアで設定を共有します。テストで設定を変更した場合は `finally` で元の値に戻します。
