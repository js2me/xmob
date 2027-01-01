# リアクション {#reactions}

副作用にはリアクションを、派生値には [`computed`](computed.md) を使います。[`onCleanup`](#restart-work-when-inputs-change) を登録すると、次の実行前や購読の終了時に処理中のリクエストをキャンセルできます。

## autorun が実行ごとに追跡するもの {#track-synchronous-reads-with-autorun}

```ts
import { autorun, observable, untracked } from '@xmob/core';

const review = observable({ compact: true, count: 2, title: 'Files', debug: false });
const stop = autorun(() => {
  const label = review.compact ? review.count : review.title;
  console.log(
    label,
    untracked(() => review.debug),
  );
});

review.title = 'Source'; // no output while compact
review.debug = true; // no subscription
review.compact = false; // Source true
review.count++; // count is no longer read
stop();
```

最初に [`autorun`](api/autorun.md) は `2 false` を出力します。コンパクト表示では `review.count` を読むため、`review.title` の変更では実行されません。`review.compact` が `false` になると、`review.count` から `review.title` に読み取り先が変わります。

xmob は毎回依存先を調べ直します。`untracked` で `review.debug` を読むと、変更を購読せずに次の実行時に最新の値を取得できます。

追跡するのは同期的な読み取りだけです。`await` の後、タイマー内、`action` でラップした関数内での読み取りは依存関係に加わりません。アクションやトランザクションの中で作成したリアクションは一番外側の呼び出しが完了すると実行されます。

## reaction で特定の値を監視する {#watch-a-selected-value-with-reaction}

```ts
import { observable, reaction } from '@xmob/core';

const review = observable({ file: 'index.ts', user: 'Ada' });
const stop = reaction(
  () => review.file,
  (file, previous) => console.log(previous, file, review.user),
  { fireImmediately: true },
);

review.user = 'Lin';
review.file = 'test.ts';
stop();
```

最初の出力は `undefined index.ts Ada` です。前の値がないため `previous` は `undefined` です。`review.user` を読むのはエフェクトだけなので、ユーザーの変更では [`reaction`](api/reaction.md) は実行されません。ファイルが変わると `index.ts test.ts Lin` が表示されます。

依存関係を収集するのは最初の関数だけです。2 番目の関数はアクションとして実行され、既定では最初の変更を待ちます。`fireImmediately: true` なら開始時にも実行され、そのときの前の値は `undefined` です。

`review` だけを返すと、追跡されるのはオブジェクトへの参照です。監視したいフィールドを読み取ってください。毎回新しい配列にフィールドの値をまとめて返すなら、`{ equals: comparer.shallow }` で要素を比較できます。

## when で条件が成立するのを待つ {#wait-once-with-when}

```ts
import { observable, when } from '@xmob/core';

const connected = observable.box(false);
const ready = when(() => connected.get(), { timeout: 1000 });
connected.set(true);
await ready;
```

`connected.set(true)` で条件が成立し、xmob は監視を終了します。その前に `ready.cancel()` を呼ぶと `WHEN_CANCELLED`、`AbortSignal` で中断すると `WHEN_ABORTED`、時間切れなら `WHEN_TIMEOUT` で Promise が拒否されます。

第 2 引数にコールバックを渡すと、[`when(predicate, effect)`](api/when.md) は購読を解除する関数を返します。条件が成立すると xmob が `effect` を 1 回だけ呼びます。

## パラメーターの変更時にリクエストをキャンセルする {#restart-work-when-inputs-change}

`id` の変更時に新しいファイルを読み込むため、`autorun` の中で `props.id` を同期的に読みます。`onCleanup(() => controller.abort())` でファイルの変更時やアンマウント時に前のリクエストを取り消します。

```tsx
import { autorun, component, makeAutoObservable } from '@xmob/core';

class Preview {
  text = 'Loading…';

  constructor(readonly props: { id: string }) {
    makeAutoObservable(this, { props: false });
    autorun(({ onCleanup }) => {
      const id = props.id;
      const controller = new AbortController();
      const { signal } = controller;
      onCleanup(() => controller.abort());
      this.text = 'Loading…';

      fetch('/files/' + encodeURIComponent(id), { signal })
        .then((response) => {
          if (!response.ok) throw new Error('File unavailable');
          return response.text();
        })
        .then((text) => {
          if (!signal.aborted) this.text = text;
        })
        .catch(() => {
          if (!signal.aborted) this.text = 'Unable to load this file';
        });
    });
  }
}

export const FilePreview = component(Preview, (model) => <pre>{model.text}</pre>);
```

キャンセル前にレスポンスが届く場合もあります。前のファイルの内容やエラーを `this.text` に書き込まないよう、`signal.aborted` を確認します。

1 回の実行につき複数の終了処理を登録できます。xmob は登録と逆の順に呼び出し、その中で読んだフィールドは追跡しません。

`reaction` のエフェクトは第 3 引数から `onCleanup` を受け取ります。`url` が変わったら古い接続を閉じてから新しい接続を開けます。`stop()` は最後の接続を閉じます。

```ts
import { observable, reaction } from '@xmob/core';

const url = observable.box('wss://example.com/events');
const stop = reaction(
  url.get,
  (next, previous, { onCleanup }) => {
    const socket = new WebSocket(next);
    onCleanup(() => socket.close());
  },
  { fireImmediately: true },
);
stop();
```

## リアクションの開始と停止 {#scheduling-and-disposal}

| `autorun` と `reaction` のオプション | 動作                                                                                             |
| ------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `signal`                             | シグナルが中断を知らせたら購読を解除します。                                                     |
| `delay`                              | 指定したミリ秒だけ待ってから実行します。                                                         |
| `scheduler`                          | `(run) => queueMicrotask(run)` のように `run` をいつ呼ぶか指定します。`delay` より優先されます。 |
| `onError`                            | 追跡中のコードで発生した同期エラーを処理します。                                                 |

`autorun` では `delay` と `scheduler` が初回から適用されます。`reaction` は比較用の初期値をすぐに読むので 2 回目から適用されます。`when` には専用の[待機とキャンセルのオプション](api/when.md#options-and-cancellation)があります。

[注入コンテキスト](di.md)内では、現在のインジェクターの破棄時に 3 種類の購読がすべて解除されます。待機中の `when` の Promise は `WHEN_ABORTED` で拒否されます。自分でインジェクターを指定するには `injector.run(() => autorun(...))` を使います。

コンポーネントのモデルやそのサービスで作った購読はマウントまで待ちます。サーバー上や、フレームワークがレンダリングを破棄した場合には開始しません。

インジェクターがない場合は、戻り値の停止関数を呼ぶか `AbortSignal` を渡します。インジェクター内でも `manualCleanup: true` で自分で解除できます。シグナルとマウント待ちは引き続き有効です。

`onError` を指定しない場合、[`autorun` はコールバックの同期例外をログに記録](errors/12.md)し、例外が発生するまでに読み取った値の監視を続けます。`reaction` で未処理の例外が発生すると、その購読は停止し、例外が呼び出し元に伝わります。キュー内のほかのリアクションは実行されます。

リアクションが自身の読み取るフィールドを変更し続けると [xmob 2](errors/2.md) が起きることがあります。ゲッターで直接計算できないか確認してください。
