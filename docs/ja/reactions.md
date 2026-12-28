# リアクション {#reactions}

ファイルが選ばれたら、リアクションでプレビューを読み込めます。完了前に別のファイルが選ばれたら [`onCleanup`](#restart-work-when-inputs-change) でリクエストを取り消せます。選択したファイルの数など、値を求めるだけなら [`computed`](computed.md) を使います。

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

[`autorun`](api/autorun.md) は既定ですぐに実行されます。`compact` が true の間は `count` を読み、`title` は読みません。`compact` が false になると `title` を読むようになり、`count` を増やしても何も出力されなくなります。`untracked` で囲めば `debug` を購読せずに出力できます。

追跡するのは同期的な読み取りだけです。`await` の後、タイマー内、明示的なアクション内での読み取りは依存関係に加わりません。更新をまとめている間に作った購読は、その処理が終わると始まります。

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

この [`reaction`](api/reaction.md) が監視するのは `review.file` です。`user` だけを変えても何も出ません。`file` を変更すると、エフェクトは前のファイル、新しいファイル、現在のユーザー `Lin` を出力します。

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

ここでは `connected` が true になると `ready` が解決されます。待機中に `ready.cancel()` を呼ぶと `WHEN_CANCELLED`、シグナルで中断すると `WHEN_ABORTED`、時間切れなら `WHEN_TIMEOUT` で Promise が拒否されます。

コールバックを使うなら [`when(predicate, effect)`](api/when.md) でエフェクトを一度だけ実行できます。戻り値は待機をやめるための関数です。

## ファイルを切り替えたらリクエストを取り消す {#restart-work-when-inputs-change}

`autorun` が追跡できるように、リクエストの前に `props.id` を読み取ります。実行ごとに専用の `AbortController` を作ります。別のファイルが選ばれると `onCleanup` が前のリクエストを中断します。プレビューを閉じれば最後のリクエストも中断されます。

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

1 回の実行につき複数の終了処理を登録できます。xmob は登録と逆の順に呼び出し、その中で読んだフィールドは追跡しません。`reaction` のエフェクトは第 3 引数から `onCleanup` を受け取ります。この例では選択中の URL が変わらない限りソケットを開いたままにします。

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

スケジューラーを指定しても、`reaction` は周囲の一括更新が終わるとすぐに初期値を同期的に読み取ります。`when` には `timeout`、`signal`、`onError` を個別に指定できます。

[注入コンテキスト](di.md)内では、現在のインジェクターの破棄時に 3 種類の購読がすべて解除されます。待機中の `when` の Promise は `WHEN_ABORTED` で拒否されます。自分でインジェクターを指定するには `injector.run(() => autorun(...))` を使います。

コンポーネントのモデルやそのサービスで作った購読はマウントまで待ちます。サーバー上や、フレームワークがレンダリングを破棄した場合には開始しません。

インジェクターがない場合は、戻り値の停止関数を呼ぶか `AbortSignal` を渡します。インジェクター内でも `manualCleanup: true` で自分で解除できます。シグナルとマウント待ちは引き続き有効です。

未処理のエラーが発生すると、その購読は停止します。キュー内のほかのリアクションは実行されます。リアクションが自身の読み取るフィールドを変更し続けると [xmob 2](errors/2.md) が起きることがあります。ゲッターで直接計算できないか確認してください。
