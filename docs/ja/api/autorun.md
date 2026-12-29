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

## コールバックが追跡する読み取りと停止方法 {#callback-and-return-value}

`view(context)` は呼び出した関数内も含め、同期的な読み取りを追跡します。明示的な[アクション](action.md)の中、`await` の後、タイマー内の読み取りは対象外です。`view` の戻り値は使われません。

コールバックは 2 つのメソッドを持つ `IReactionContext` を受け取ります。

- `onCleanup(fn)` は `view` の次の呼び出し前と購読解除時に `fn` を実行します。複数登録した場合は逆順に同期実行し、内部の読み取りを追跡しません。
- `dispose()` を使えば `view` は初回から自分で停止できます。

途中で購読を止めるには `autorun` が返す `IReactionDisposer` を呼び出します。`Symbol.dispose` に対応した環境なら `using stop = autorun(...)` と書けます。通常、[インジェクター](create-injector.md)を破棄すると購読も解除されます。

## オプション {#options}

既定では現在の一括更新の終了時に `autorun` が同期実行されます。遅延有効化するモデルでは初回実行がマウントまで待ちます。[`reaction`](reaction.md) も同じ `IAutorunOptions` を受け付けます。

| オプション       | 動作                                                                                          |
| ---------------- | --------------------------------------------------------------------------------------------- |
| `name`           | 診断時に購読を識別する名前です。                                                              |
| `delay`          | 実行までの待ち時間をミリ秒で指定します。既定は `0` です。                                     |
| `scheduler(run)` | 任意のタイミングで `run` を呼びます。指定すると `delay` は無視されます。                      |
| `signal`         | 中断すると購読が止まります。すでに中断済みなら初回も実行しません。                            |
| `onError(error)` | 同期エラーを処理します。指定しなければ xmob は購読を止めてエラーを再送出します。              |
| `manualCleanup`  | `true` ならインジェクター破棄時の購読解除は自分で行います。遅延有効化と `signal` は有効です。 |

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

実行ごとにその時点の値を保存します。`onCleanup` の実行時には `room.get()` がすでに新しい値を返すことがあります。

値を比較してからエフェクトを実行するなら [`reaction`](reaction.md)、条件が一度成立したら止めるなら [`when`](when.md) を使います。
