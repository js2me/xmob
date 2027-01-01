# autorun

`autorun(view, options?)` は `view` を一度実行し、読み取った値を監視します。依存関係は実行のたびに新しくなります。

実行されない分岐には依存関係が生じません。`user.name` の変更で再実行されるのは、前回そのフィールドを読み取った場合だけです。

```ts
import { autorun, observable } from '@xmob/core';

const user = observable({ name: 'Ada', online: false });
const stop = autorun(() => console.log(user.online ? user.name : 'Offline'));

user.name = 'Lin'; // name was never read
user.online = true; // Lin
user.name = 'Sam'; // Sam
stop();
```

`user.online` が `false` の間は `Offline` と表示され、名前は追跡されません。ユーザーがオンラインになると `Lin` を出力し、`user.name` の変更を購読します。

## コールバックが追跡する読み取りと停止方法 {#callback-and-return-value}

`view(context)` は呼び出した関数内も含め、同期的な読み取りを追跡します。明示的に指定した [`action`](action.md) の中、`await` の後、タイマー内での読み取りは購読の対象外です。xmob は `view` の戻り値を使いません。

[`makeAutoObservable`](make-auto-observable.md#inference) が自動判定したメソッドを `autorun` から呼ぶと、xmob はそのメソッドが読み取ったフィールドを追跡します。たとえば `readCount()` が `this.count` を返す場合、`store.count` が変わると `autorun(() => store.readCount())` が再実行されます。

コールバックの引数 `context` は `IReactionContext` 型で、2 つのメソッドを持ちます。

- `onCleanup(fn)` は `view` の次の呼び出し前と購読解除時に `fn` を実行します。複数登録した場合は逆順に同期実行し、内部の読み取りを追跡しません。
- `dispose()` を使えば `view` は初回から自分で停止できます。

この例の `stop` は購読を解除する `IReactionDisposer` 型の関数です。`Symbol.dispose` に対応した環境では `using stop = autorun(...)` と書くと、ブロックを抜けたときにリアクションが停止します。既定では[インジェクター](create-injector.md)を破棄すると購読も解除されます。

## オプション {#options}

既定では現在の一括更新の終了時に `autorun` が同期実行されます。遅延有効化するモデルでは初回実行がマウントまで待ちます。[`reaction`](reaction.md) も同じ `IAutorunOptions` を受け付けます。

| オプション       | 動作                                                                                          |
| ---------------- | --------------------------------------------------------------------------------------------- |
| `name`           | 診断時に購読を識別する名前です。                                                              |
| `delay`          | 実行までの待ち時間をミリ秒で指定します。既定は `0` です。                                     |
| `scheduler(run)` | 任意のタイミングで `run` を呼びます。`scheduler` を指定すると `delay` は無視されます。        |
| `signal`         | 中断すると購読が止まります。すでに中断済みなら初回も実行しません。                            |
| `onError(error)` | `view` の同期エラーを既定のログ出力に代わって処理します。                                     |
| `manualCleanup`  | `true` ならインジェクター破棄時の購読解除は自分で行います。遅延有効化と `signal` は有効です。 |

`onError` を指定しない場合、xmob は [`view` の同期エラーをログに記録](/ja/errors/12.md)し、例外が発生するまでに読み取った値の監視を続けます。初回の実行に失敗しても、いずれかの値が変わると `view` が再実行されます。本番ではエラーの解説ページへのリンクだけがコンソールに表示されます。

## 再実行前のクリーンアップ {#cleanup-example}

```ts
import { autorun, observable } from '@xmob/core';

const room = observable.box('Lobby');
const stop = autorun(({ onCleanup }) => {
  const name = room.get();
  console.log('Join', name);
  onCleanup(() => console.log('Leave', name));
});

room.set('Docs'); // Leave Lobby, Join Docs
stop(); // Leave Docs
```

`onCleanup` の実行時には `room.get()` はすでに `'Docs'` を返します。前回の実行時に保存した `name` には `'Lobby'` が残っているので、`Join Docs` の前に `Leave Lobby` が出力されます。

値を比較してからエフェクトを実行するなら [`reaction`](reaction.md)、条件が一度成立したら止めるなら [`when`](when.md) を使います。

## 1 つの box または computed を購読する {#subscribe}

購読する値が決まっている場合は `subscribe(source, listener)` を使います。トランザクション内でも、登録時に現在の値がすぐに渡されます。通知が始まるまでの書き込みは、トランザクションの終了時に 1 回の更新にまとめられます。リスナーがさらに書き込むと、`runInAction` が戻る前に次の通知が届くことがあります。この例では `false`、続いて `true` が出力されます。2 を設定したときは偶数のままなので通知されません。

```ts
import { computed, observable, runInAction } from '@xmob/core';
import { subscribe } from '@xmob/core/subscribe';

const count = observable.box(0);
const odd = computed(() => count.get() % 2 === 1);
const stop = subscribe(odd, (value) => console.log(value)); // false
count.set(2);
runInAction(() => {
  count.set(4);
  count.set(5);
}); // true
stop();
```

更新時に xmob が値を読み取るのは、購読者の数にかかわらず 1 回です。コールバックで他の observable を読んでも依存関係は増えません。依存先が変わる場合は `autorun` を使います。

解除するには `stop()` を呼び出すか `Symbol.dispose` を使います。インジェクターはこの購読を管理しません。初回の呼び出しで例外が発生すると登録は取り消されます。以降の更新で例外が発生した場合は、残りの購読者に通知してから最初のエラーを呼び出し元に送出します。
