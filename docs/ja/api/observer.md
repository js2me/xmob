# observer

`@xmob/core` の `observer(view)` は関数コンポーネントを受け取り、TypeScript のシグネチャを保ちます。React では変更を追跡するコンポーネントを、Solid では元の関数 `view` を返します。[Vite 用の `xmob()` プラグイン](/ja/vite.md#tracking-jsx)が React と Solid の実装を切り替えます。この変換がないとコアの関数は [xmob 1](/ja/errors/1.md) を投げます。

```tsx
import { observable, observer } from '@xmob/core';

const unread = observable.box(2);

export const Inbox = observer(() => (
  <button onClick={() => unread.set(0)}>Unread {unread.get()}</button>
));
```

すべての `Inbox` インスタンスがモジュールで定義した `unread` を共有します。ボタンを 1 つ押すと、すべてのボタンの表示が `Unread 2` から `Unread 0` に変わります。インスタンスごとに状態を分けるには [`component`](component.md) を使います。

## React

`@xmob/react` の `observer` はコンポーネントを `memo` でラップし、レンダリング中に読んだ値の変更を購読します。`unread` が変わると props が同じでも React は `Inbox` を再レンダリングします。

プラグインは JSX を含む関数のほとんどを自動認識します。認識できる JSX がない場合は、`observer(() => String(unread.get()))` のように [`observer` を明示します](/ja/react.md#explicit-tracking)。

## Solid

Solid ではプラグインは関数を変更しません。[リアクティブな JSX 式](/ja/solid.md#keep-reads-inside-reactive-expressions)か、そこから呼ばれる関数内で値を読みます。初期化時に `const count = unread.get()` と書くと、ボタンを押しても `count` は `2` のままです。
