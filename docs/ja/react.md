# React

React 18 または 19 では `@xmob/core` と `@xmob/react` をアプリに[インストール](getting-started.md#react)し、Vite に `@xmob/vite-plugin` を追加します。コードでは `@xmob/core` からインポートします。JSX のビルド時にプラグインが React アダプターのインポートを追加します。

## レンダリング中の読み取りの追跡 {#read-a-store-during-render}

```tsx
import { observable } from '@xmob/core';

const review = observable({ files: ['index.ts', 'test.ts'] });

export function NextFile() {
  return (
    <button disabled={!review.files.length} onClick={() => review.files.shift()}>
      {review.files[0] ?? 'All done'}
    </button>
  );
}
```

レンダリング中に読み取った監視対象の値が変わると、props が同じでも再レンダリングが起こります。イベントハンドラー内の読み取りだけでは購読されません。

ブラウザーではすべての `NextFile` がモジュールで定義したストアを共有します。SSR では[リクエストごとにストアを作成](ssr.md#per-request-state)します。

## モデルのライフサイクルとコンポーネントのキー {#keep-local-state}

コンポーネントの関数本体でストアを作ると、レンダリングのたびに新しいインスタンスになります。ローカルな状態を維持するには、モジュールで[コンポーネントのモデル](models.md)を定義します。

```tsx
import { component, observable } from '@xmob/core';

class Draft {
  text = observable.box('');
  constructor(readonly props: { file: string }) {}
}

const Editor = component(Draft, (draft) => (
  <label>
    {draft.props.file}
    <input value={draft.text.get()} onChange={(e) => draft.text.set(e.currentTarget.value)} />
  </label>
));

export function Review({ file }: { file: string }) {
  return <Editor key={file} file={file} />;
}
```

`key` が変わると React は `Editor` を再マウントし、新しい `Draft` を作ります。props だけが変わる場合は画面の描画前に既存の props オブジェクトを更新します。Fast Refresh でもモデルが置き換わる場合があります。

子コンポーネントは [`inject.get(Draft)`](models.md#inject-a-parent-model) で最も近い `Draft` を取得できます。JSX で `draft.text.get()` を読むと子が変更を購読します。

## observer で関数をラップする場合 {#explicit-tracking}

Vite プラグインは JSX を目印にコンポーネントを判別します。`FileCount` は文字列を返すため、[`observer`](api/observer.md) を明示的に使います。

```tsx
import { observable, observer } from '@xmob/core';

const count = observable.box(0);
export const FileCount = observer(() => String(count.get()));
```

プラグインは通常の同期 JSX コンポーネントを認識します。`memo` や `forwardRef` でラップしたものも対象です。ウィジェットが後から描画用コールバックを呼ぶ場合は、変更を追跡したい部分を独立したコンポーネントにします。

## Strict Mode とサーバーサイドレンダリング {#strict-mode-and-server-rendering}

React はレンダリングを途中で破棄してやり直すことがあります。モデルのコンストラクターは試行ごとに呼ばれ得ますが、購読が始まるのは React が結果を反映した後です。ブラウザーで行う処理は [`onMount` またはプラグインが管理するコンストラクター内の呼び出し](ssr.md#choose-when-code-runs)にまとめます。

[実例](examples.md) · [React のエントリーポイント](../examples/react/main.tsx)

[10,000 行の編集で MobX 7 と xmob を比較する](examples.md#react-table)。
