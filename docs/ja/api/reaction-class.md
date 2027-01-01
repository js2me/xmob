# Reaction

レンダラー側で更新のタイミングを決めるには `new Reaction(name, invalidate, onError?)` を使います。レンダリング中に `track` を呼びます。依存先が変わると xmob が `invalidate` を呼び、いつ値を読み直すかはレンダラーが決めます。自動更新には [`reaction`](reaction.md) または [`autorun`](autorun.md) を使います。

```ts
import { observable, Reaction } from '@xmob/core';

const label = observable.box('Draft');
const view = new Reaction('Title', () => queueMicrotask(render));

function render() {
  view.track(() => console.log(label.get()));
}

render(); // Draft
label.set('Saved');
await Promise.resolve(); // Saved
view.dispose();
```

最初に `render()` は `Draft` と出力します。`label.set('Saved')` の後、`invalidate` が `render` をマイクロタスクのキューに追加します。`await Promise.resolve()` が完了する頃には、すでにコンソールに `Saved` と表示されています。

## コンストラクター {#constructor}

- `name: string` は診断時にリアクションを識別する名前です。
- `invalidate: () => void` は依存先が変わると実行されます。ここで次の `track` をスケジュールし、新しい値を読み取って依存関係を集め直します。
- `onError(error, reaction)` は `track` 内で発生した同期エラーを受け取ります。ハンドラーがなければ呼び出し元にエラーが伝わります。

## メソッド {#methods}

| メソッド                | 動作                                                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `track<T>(fn: () => T)` | `fn` を実行し、以前の依存先を今回読み取ったものに置き換えます。関数の結果を返します。`dispose()` の後や `onError` でエラーを処理した場合は `undefined` を返します。 |
| `detach()`              | 現在の購読を解除します。次の `track` で再び購読できます。                                                                                                           |
| `dispose()`             | リアクションを完全に停止します。以後 `track` を呼んでも `fn` は実行されません。                                                                                     |

`view[Symbol.dispose]()` でも `Reaction` を破棄できます。外部データの変更を xmob に知らせる方法は [`createAtom`](create-atom.md) を参照してください。
