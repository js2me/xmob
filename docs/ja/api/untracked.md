# untracked

`untracked<T>(fn: () => T): T` は同期的に `fn` を呼び、その結果を返します。呼び出し元は `fn` が読んだ値を購読しません。

この例はリビジョンごとに一度ログを出します。ファイル名を変えただけでは何も出ません。リビジョンが変わると、最新のファイル名を含む行が出ます。

```ts
import { autorun, observable, untracked } from '@xmob/core';

const file = observable({ name: 'notes.md', revision: 1 });
const stop = autorun(() => {
  const name = untracked(() => file.name);
  console.log(name, file.revision); // notes.md 1
});

file.name = 'todo.md'; // no output
file.revision++; // todo.md 2
stop();
```

## フィールドを読み取る場所 {#tracking-boundaries}

プロパティへのアクセスはコールバック内で行います。`untracked(() => file.name)` なら `name` を追跡しません。`untracked(() => file).name` では `name` を読む時点で追跡が再開しています。

`untracked` が変えるのは読み取りの扱いだけです。書き込みもまとめるなら [`runInAction`](run-in-action.md)、式をエフェクトと分けて追跡するなら [`reaction`](reaction.md) を使います。
