# observer

`@xmob/core` の `observer(view)` は関数コンポーネントを受け取り、TypeScript のシグネチャを保ちます。[Vite 用の `xmob()` プラグイン](/ja/vite.md#tracking-jsx)が React と Solid の実装を切り替えます。この変換がないとコアの関数は [xmob 1](/ja/errors/1.md) を投げます。

```tsx
import { observable, observer } from '@xmob/core';

const unread = observable.box(2);

export const Inbox = observer(() => (
  <button onClick={() => unread.set(0)}>Unread {unread.get()}</button>
));
```

`Inbox` を 2 つ表示して、どちらかのボタンを押してみてください。モジュールのボックス `unread` を共有しているので、両方の表示が `Unread 2` から `Unread 0` に変わります。個別に状態を持たせるには [`component`](component.md) を使います。

## React

プラグインは `@xmob/react` の `observer` を使います。返されるコンポーネントはメモ化され、レンダリング中に監視対象の値の読み取りを追跡します。props が同じでも `unread` が変われば再レンダリングが予定されます。

プラグインは JSX を含む関数のほとんどを自動認識します。認識できる JSX がない場合は、`observer(() => String(unread.get()))` のように [`observer` を明示します](/ja/react.md#explicit-tracking)。

## Solid

プラグインは関数を変更しません。Solid はボタン内の [JSX 式](/ja/solid.md#keep-reads-inside-reactive-expressions)で `unread.get()` を追跡します。初期化時に一度だけ数を読むと、ボタンには最初の数が表示され続けます。JSX 内か、JSX から呼ぶ関数内で読み取ってください。
