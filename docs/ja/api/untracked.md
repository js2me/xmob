# untracked

`untracked<T>(fn: () => T): T` は同期的に `fn` を呼び、その結果を返します。呼び出し元は `fn` が読んだ値を購読しません。

たとえば、新しい版ができるたびにファイル名を表示し、名前の変更だけでは `autorun` を実行しないようにします。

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

`untracked(() => file.name)` は追跡を止めている間に `name` を読みます。そのため `autorun` が新しい名前 `todo.md` を表示するのは、`file.revision` が変わった後です。

`untracked(() => file).name` はオブジェクト自体を返します。`.name` を読む時点で追跡が再開しているので、名前を変えただけでも `autorun` が実行されます。

`untracked` が変えるのは読み取りの扱いだけです。書き込みもまとめるなら [`runInAction`](run-in-action.md)、式をエフェクトと分けて追跡するなら [`reaction`](reaction.md) を使います。
